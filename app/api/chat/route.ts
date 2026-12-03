import { database } from '@/lib/chat/db';
type Session = { id:string; nickname:string; state:string; room_id:string|null; last_peer:string|null; heartbeat:number; typing_at:number; created_at:number };
const freshFor = 45000;
const json = (value:unknown,status=200) => Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
async function hash(value:string){ return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join(''); }
async function stats(db:D1Database,now:number){
  return await db.prepare("SELECT COUNT(*) AS online, COALESCE(SUM(state='waiting'),0) AS waiting FROM chat_sessions WHERE state IN ('waiting','connected') AND heartbeat>?").bind(now-freshFor).first();
}
async function end(db:D1Database,me:Session){
  if(me.room_id) await db.batch([
    db.prepare("UPDATE chat_sessions SET last_peer=(SELECT id FROM chat_sessions p WHERE p.room_id=? AND p.id!=chat_sessions.id LIMIT 1),state='ended',typing_at=0 WHERE room_id=?").bind(me.room_id,me.room_id),
    db.prepare('DELETE FROM chat_messages WHERE room_id=?').bind(me.room_id),
  ]);
  else await db.prepare("UPDATE chat_sessions SET state='idle',typing_at=0 WHERE id=?").bind(me.id).run();
}
async function match(db:D1Database,id:string,now:number){
  const room=crypto.randomUUID();
  await db.batch([
    db.prepare(`UPDATE chat_sessions SET room_id=? WHERE id=(SELECT p.id FROM chat_sessions p JOIN chat_sessions me ON me.id=? WHERE p.id!=me.id AND p.state='waiting' AND p.room_id IS NULL AND p.heartbeat>? AND (me.last_peer IS NULL OR p.id!=me.last_peer) AND (p.last_peer IS NULL OR p.last_peer!=me.id) AND me.state='waiting' AND me.room_id IS NULL ORDER BY random() LIMIT 1)`).bind(room,id,now-freshFor),
    db.prepare("UPDATE chat_sessions SET room_id=? WHERE id=? AND state='waiting' AND room_id IS NULL AND EXISTS(SELECT 1 FROM chat_sessions WHERE room_id=?)").bind(room,id,room),
    db.prepare("UPDATE chat_sessions SET state='connected' WHERE room_id=?").bind(room),
  ]);
}
async function snapshot(db:D1Database,id:string,now:number){
  let me=await db.prepare('SELECT * FROM chat_sessions WHERE id=?').bind(id).first<Session>();
  if(!me) return {state:'idle',messages:[],...await stats(db,now)};
  if(me.state==='waiting'){await match(db,id,now);me=(await db.prepare('SELECT * FROM chat_sessions WHERE id=?').bind(id).first<Session>())!;}
  let peer=me.room_id?await db.prepare('SELECT * FROM chat_sessions WHERE room_id=? AND id!=? LIMIT 1').bind(me.room_id,id).first<Session>():null;
  if(me.state==='connected'&&(!peer||peer.state!=='connected'||peer.heartbeat<now-freshFor)){
    await end(db,me);me.state='ended';peer=null;
  }
  const result=me.room_id&&me.state==='connected'?await db.prepare('SELECT id,body,created_at,sender=? AS own FROM chat_messages WHERE room_id=? ORDER BY created_at DESC,id DESC LIMIT 200').bind(id,me.room_id).all():{results:[]};
  return {state:me.state,room:me.room_id,nickname:me.nickname,peer:peer?.nickname??null,typing:!!peer&&peer.typing_at>now-3500,messages:result.results.reverse(),...await stats(db,now)};
}
export async function GET(){try{return json(await stats(database(),Date.now()));}catch(error){console.error('Chat counts unavailable',error);return json({error:'접속 현황을 불러오지 못했어요.'},503);}}
export async function POST(request:Request){
 try{
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)return json({error:'허용되지 않은 요청이에요.'},403);
  if(Number(request.headers.get('content-length')??0)>8192)return json({error:'메시지가 너무 길어요.'},413);
  const raw=await request.text();if(raw.length>8192)return json({error:'메시지가 너무 길어요.'},413);
  let data:Record<string,unknown>;try{data=JSON.parse(raw);}catch{return json({error:'올바르지 않은 요청이에요.'},400);}
  if(!data||typeof data!=='object')return json({error:'올바르지 않은 요청이에요.'},400);
  const action=data.action,db=database(),now=Date.now();
  if(!['join','poll','send','leave','next'].includes(String(action)))return json({error:'알 수 없는 요청이에요.'},400);
  const token=request.headers.get('authorization')?.replace(/^Bearer /,'');
  let me=token?await db.prepare('SELECT * FROM chat_sessions WHERE token_hash=? AND created_at>?').bind(await hash(token),now-86400000).first<Session>():null;
  let issued:string|undefined;
  if(!me){
   if(action!=='join')return json({error:'입장 시간이 만료됐어요. 다시 시작해 주세요.',expired:true},401);
   const nickname=typeof data.nickname==='string'?data.nickname.trim():'';
   if(nickname.length<2||nickname.length>12||/[\x00-\x1f\x7f]/.test(nickname))return json({error:'닉네임을 2~12자로 입력해 주세요.'},400);
   issued=crypto.randomUUID()+crypto.randomUUID();
   me={id:crypto.randomUUID(),nickname,state:'idle',room_id:null,last_peer:null,heartbeat:now,typing_at:0,created_at:now};
   await db.prepare("INSERT INTO chat_sessions(id,token_hash,nickname,state,heartbeat,created_at) VALUES(?,?,?,'idle',?,?)").bind(me.id,await hash(issued),nickname,now,now).run();
  }
  if(action==='leave'||action==='next'){
   if(data.room!==me.room_id)return json({error:'대화 상태가 바뀌었어요. 다시 시도해 주세요.'},409);
   await end(db,me);
  }
  if(action==='join'||action==='next'){
   const nickname=typeof data.nickname==='string'?data.nickname.trim():me.nickname;
   if(nickname.length<2||nickname.length>12||/[\x00-\x1f\x7f]/.test(nickname))return json({error:'닉네임을 2~12자로 입력해 주세요.'},400);
   await db.batch([
    db.prepare("DELETE FROM chat_messages WHERE room_id NOT IN (SELECT room_id FROM chat_sessions WHERE state='connected' AND heartbeat>? AND room_id IS NOT NULL)").bind(now-freshFor),
    db.prepare('DELETE FROM chat_sessions WHERE created_at<? OR heartbeat<?').bind(now-86400000,now-86400000),
    db.prepare("UPDATE chat_sessions SET nickname=?,state='waiting',room_id=NULL,heartbeat=?,typing_at=0 WHERE id=? AND state NOT IN ('waiting','connected')").bind(nickname,now,me.id),
   ]);
  }
  if(action==='send'){
   const body=typeof data.body==='string'?data.body.trim():'';
   if(!body||body.length>1000||typeof data.id!=='string'||!/^[a-z0-9-]{36}$/i.test(data.id))return json({error:'메시지는 1~1,000자로 입력해 주세요.'},400);
   if(me.state!=='connected'||data.room!==me.room_id)return json({error:'대화가 종료됐어요. 새로운 상대를 찾아 주세요.'},409);
   const result=await db.batch([
    db.prepare(`INSERT OR IGNORE INTO chat_messages(id,room_id,sender,body,created_at) SELECT ?,room_id,id,?,? FROM chat_sessions s WHERE id=? AND state='connected' AND room_id=? AND last_sent<? AND EXISTS(SELECT 1 FROM chat_sessions p WHERE p.room_id=s.room_id AND p.id!=s.id AND p.state='connected' AND p.heartbeat>?)`).bind(data.id,body,now,me.id,me.room_id,now-350,now-freshFor),
    db.prepare("UPDATE chat_sessions SET last_sent=?,typing_at=0 WHERE id=? AND EXISTS(SELECT 1 FROM chat_messages WHERE id=? AND created_at=?)").bind(now,me.id,data.id,now),
   ]);
   if(result[0].meta.changes===0){const exists=await db.prepare('SELECT id FROM chat_messages WHERE id=? AND sender=? AND room_id=?').bind(data.id,me.id,me.room_id).first();if(!exists)return json({error:'잠시 후 다시 보내 주세요. 상대가 나갔을 수도 있어요.'},429);}
  }
  await db.prepare('UPDATE chat_sessions SET heartbeat=?,typing_at=? WHERE id=?').bind(now,action==='poll'&&data.typing===true?now:0,me.id).run();
  return json({...await snapshot(db,me.id,now),...(issued?{token:issued}:{})});
 }catch(error){console.error('Chat operation failed',error);return json({error:'연결이 잠시 불안정해요. 잠시 후 다시 시도해 주세요.'},503);}
}
