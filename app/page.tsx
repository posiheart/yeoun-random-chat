'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, MessagesSquare, Shuffle, Sparkles, ShieldCheck, Send, X, LoaderCircle, LockKeyhole, Info, Check, LogOut, Smile, CircleHelp } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '@/components/ui/empty';

type Message={id:string;body:string;own:number;created_at:number};
type Chat={state:'idle'|'waiting'|'connected'|'ended';room:string|null;peer:string|null;typing:boolean;messages:Message[];online:number;waiting:number;token?:string;nickname?:string};
const initial:Chat={state:'idle',room:null,peer:null,typing:false,messages:[],online:0,waiting:0};
const prompts=['오늘 하루는 어땠나요?','요즘 가장 자주 듣는 노래는?','갑자기 하루가 비면 뭘 하고 싶어요?'];
function newName(){const a=['느긋한','반가운','조용한','다정한','산책하는'];const b=['구름','고래','달','여우','여행자'];return a[Math.floor(Math.random()*a.length)]+' '+b[Math.floor(Math.random()*b.length)];}
function time(ms:number){return new Date(ms).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false});}
export default function Home(){
 const [chat,setChat]=useState<Chat>(initial),[nickname,setNickname]=useState('느긋한 구름'),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[guide,setGuide]=useState(false),[confirm,setConfirm]=useState<'leave'|'next'|null>(null),[elapsed,setElapsed]=useState(0),[countsReady,setCountsReady]=useState(false);
 const token=useRef(''),current=useRef(chat),draftRef=useRef(draft),lock=useRef(false),bottom=useRef<HTMLDivElement>(null),composer=useRef<HTMLTextAreaElement>(null),started=useRef(0),mounted=useRef(true),sendId=useRef<{body:string;room:string|null;id:string}|null>(null);
 current.current=chat;draftRef.current=draft;
 const request=useCallback(async(action:string,extra:Record<string,unknown>={})=>{
  const res=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json',...(token.current?{Authorization:`Bearer ${token.current}`}:{})},body:JSON.stringify({action,...extra})});
  const data=await res.json() as Chat & {expired?:boolean;error?:string};
  if(!res.ok){if(data.expired){token.current='';sessionStorage.removeItem('yeoun-session');setChat(initial);}throw new Error(data.error||'연결하지 못했어요. 다시 시도해 주세요.');}
  if(data.token){token.current=data.token;sessionStorage.setItem('yeoun-session',data.token);}
  if(mounted.current){setChat(data);setCountsReady(true);}
  return data as Chat;
 },[]);
 const act=useCallback(async(action:string)=>{
  if(lock.current)return;
  lock.current=true;setBusy(true);setError('');
  try{
   await request(action,{nickname,room:current.current.room});
   if(action==='join'||action==='next'){localStorage.setItem('yeoun-nickname',nickname);setDraft('');started.current=Date.now();setElapsed(0);sendId.current=null;}
   if(action==='leave'){setDraft('');setChat(c=>({...c,state:'idle',messages:[],room:null}));}
  }catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}
 },[nickname,request]);
 const send=useCallback(async()=>{
  const body=draftRef.current.trim();if(!body||lock.current||current.current.state!=='connected')return;
  const room=current.current.room;
  if(sendId.current?.body!==body||sendId.current?.room!==room)sendId.current={body,room,id:crypto.randomUUID()};
  lock.current=true;setBusy(true);setError('');
  try{await request('send',{body,room,id:sendId.current.id});setDraft(d=>d.trim()===body?'':d);sendId.current=null;composer.current?.focus();}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}
 },[request]);
 useEffect(()=>{
  mounted.current=true;
  const saved=localStorage.getItem('yeoun-nickname');if(saved)setNickname(saved);
  token.current=sessionStorage.getItem('yeoun-session')||'';
  if(token.current){lock.current=true;request('poll').then(c=>{if(c.nickname)setNickname(c.nickname);if(c.state==='waiting')started.current=Date.now();}).catch(e=>setError(e.message)).finally(()=>lock.current=false);}
  else fetch('/api/chat').then(r=>r.ok?r.json() as Promise<Pick<Chat,'online'|'waiting'>>:Promise.reject()).then(d=>{setChat(c=>({...c,...d}));setCountsReady(true);}).catch(()=>{});
  const poll=setInterval(async()=>{
   if(lock.current)return;
   if(token.current&&(current.current.state==='waiting'||current.current.state==='connected')){
    lock.current=true;try{await request('poll',{typing:!!draftRef.current});setError('');}catch(e){setError((e as Error).message);}finally{lock.current=false;}
   }
  },1400);
  const countPoll=setInterval(()=>{if(!token.current||['idle','ended'].includes(current.current.state))fetch('/api/chat').then(r=>r.ok?r.json() as Promise<Pick<Chat,'online'|'waiting'>>:Promise.reject()).then(d=>{setChat(c=>({...c,...d}));setCountsReady(true);}).catch(()=>{});},12000);
  const timer=setInterval(()=>setElapsed(started.current?Math.floor((Date.now()-started.current)/1000):0),1000);
  const exit=()=>{if(token.current)void fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token.current}`},body:JSON.stringify({action:'leave',room:current.current.room}),keepalive:true});};
  window.addEventListener('pagehide',exit);
  return()=>{mounted.current=false;clearInterval(poll);clearInterval(countPoll);clearInterval(timer);window.removeEventListener('pagehide',exit);};
 },[request]);
 useEffect(()=>{bottom.current?.scrollIntoView({behavior:'smooth',block:'nearest'});},[chat.messages.length,chat.typing]);
 useEffect(()=>{if(chat.state==='connected')composer.current?.focus();},[chat.state]);
 useEffect(()=>{
  type Tool={name:string;description:string;inputSchema:object;annotations:object;execute:(input:unknown)=>unknown};
  const context=(document as Document&{modelContext?:{registerTool:(tool:Tool,options:{signal:AbortSignal})=>unknown}}).modelContext;
  if(!context?.registerTool)return;
  const lifecycle=new AbortController();
  try{void Promise.resolve(context.registerTool({name:'get_chat_status',description:'Read the current random chat connection and participant nickname. Does not send or start a conversation.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:true},execute:()=>({state:current.current.state,peer:current.current.peer,waiting:current.current.waiting})},{signal:lifecycle.signal})).catch(()=>{});
  void Promise.resolve(context.registerTool({name:'stage_chat_message',description:'Place a draft into the visible message composer for review. Does not send the message.',inputSchema:{type:'object',properties:{text:{type:'string',minLength:1,maxLength:1000}},required:['text'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute:(input)=>{const t=(input as {text?:unknown})?.text;if(typeof t!=='string'||!t.trim()||t.length>1000)throw new Error('Text must contain 1–1000 characters.');if(current.current.state!=='connected')throw new Error('Connect to a partner first.');setDraft(t);return {staged:true,sent:false};}},{signal:lifecycle.signal})).catch(()=>{});}catch{}
  return()=>lifecycle.abort();
 },[]);
 const active=chat.state==='waiting'||chat.state==='connected';
 return <div className="app-shell">
  <header className="site-header"><a className="brand" href="/" aria-label="여운 홈"><span className="brand-symbol"><MessageCircle size={23} strokeWidth={2.4}/></span><span>여운<span className="brand-dot">.</span></span></a><nav aria-label="주요 메뉴"><span className="nav-active">랜덤채팅</span><button onClick={()=>setGuide(true)}>이용안내</button></nav><span className="header-note">우연히 만나는, 새로운 이야기</span><button className="mobile-help icon-button" onClick={()=>setGuide(true)} aria-label="이용안내"><CircleHelp size={21}/></button></header>
  <main className="main-wrap"><div className="page-heading"><div><div className="eyebrow">A LITTLE HELLO, A NEW CONNECTION</div><h1>가볍게, 안녕.</h1><p>지금 이 순간, 새로운 사람과 이야기를 나눠보세요.</p></div><div className="live-count"><span className={countsReady?'live-dot':'muted-dot'}/>{countsReady?<><strong>{chat.online}</strong>명 대화 참여 중</>:'접속 현황 확인 중'}</div></div>
  <div className="workspace"><aside className="side-panel"><section className="profile-card"><div className="section-kicker">MY PROFILE <span>익명으로 만나요</span></div><div className="profile-avatar"><Smile size={38} strokeWidth={1.5}/></div><h2>오늘의 나는</h2><p className="profile-caption">어떤 이름으로 불리고 싶나요?</p><label htmlFor="nickname">닉네임</label><div className="nickname-wrap"><input id="nickname" value={nickname} maxLength={12} disabled={active||busy} onChange={e=>setNickname(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&!active)void act('join');}} aria-describedby="name-help"/><button title="랜덤 닉네임" aria-label="랜덤 닉네임" disabled={active||busy} onClick={()=>setNickname(newName())}><Shuffle size={18}/></button></div><div id="name-help" className="input-help">2~12자 · 실명은 사용하지 않아도 돼요</div>
   <button className="start-button" disabled={busy||nickname.trim().length<2} onClick={()=>{if(chat.state==='connected')setConfirm('next');else void act(chat.state==='waiting'?'leave':'join');}}>{busy?<LoaderCircle size={19} className="spin"/>:chat.state==='waiting'?<X size={18}/>:<Shuffle size={19}/>} {chat.state==='connected'?'다음 상대 찾기':chat.state==='waiting'?'대기 취소':'대화 시작하기'}</button><div className="profile-foot"><LockKeyhole size={13}/> 상대에게는 닉네임만 보여요</div></section>
   <section className="tips-card"><div className="tip-icon"><Sparkles size={20}/></div><h3>첫마디가 어렵다면</h3><p>작은 질문 하나로 시작해 보세요.</p><div className="conversation-prompts">{prompts.map((p,i)=><button key={p} disabled={chat.state!=='connected'} onClick={()=>{setDraft(p);composer.current?.focus();}}><span>0{i+1}</span>{p}</button>)}</div></section>
   <div className="side-bottom"><ShieldCheck size={17}/><span>서로의 하루에 다정한 여운을.</span></div></aside>
   <section className="chat-panel" aria-label="랜덤채팅 대화창"><header className="chat-header"><div className="room-icon"><MessageCircle size={22}/></div><div className="room-title"><h2>{chat.state==='connected'?chat.peer:'1:1 랜덤채팅'}</h2><p><span className={`status-dot ${chat.state}`}/>{chat.state==='connected'?'연결되었어요 · 인사를 건네보세요':chat.state==='waiting'?'새로운 상대를 찾고 있어요':chat.state==='ended'?'대화가 종료되었어요':'새로운 대화를 기다리고 있어요'}</p></div><span className="anonymous-badge"><LockKeyhole size={12}/> 익명 대화</span>{chat.state==='connected'&&<button className="icon-button leave-button" onClick={()=>setConfirm('leave')} title="대화 나가기" aria-label="대화 나가기"><LogOut size={19}/></button>}</header>
   <div className="chat-body" role="log" aria-live="polite" aria-relevant="additions text">
    {chat.state==='idle'&&<Empty className="welcome"><EmptyHeader><div className="welcome-icon"><MessagesSquare size={48} strokeWidth={1.35}/><span className="small-spark"><Sparkles size={17}/></span></div><span className="welcome-label">새로운 대화의 시작</span><EmptyTitle className="welcome-title">어떤 이야기가<br/>기다리고 있을까요?</EmptyTitle><EmptyDescription className="welcome-description">닉네임을 정하고 대화를 시작해 보세요.<br/>지금 접속한 누군가와 무작위로 연결돼요.</EmptyDescription></EmptyHeader><div className="welcome-pills"><span><Check size={14}/> 1:1 대화</span><span><Check size={14}/> 닉네임으로 연결</span></div><span className="welcome-divider"/><div className="welcome-note">좋은 대화는 짧은 “안녕”에서 시작되니까요.</div></Empty>}
    {chat.state==='waiting'&&<Empty className="welcome"><EmptyHeader><div className="welcome-icon searching"><Shuffle size={44} strokeWidth={1.4}/></div><span className="welcome-label">{String(Math.floor(elapsed/60)).padStart(2,'0')}:{String(elapsed%60).padStart(2,'0')} 기다리는 중</span><EmptyTitle className="welcome-title">당신의 다음 대화를<br/>찾고 있어요.</EmptyTitle><EmptyDescription className="welcome-description">다른 사람이 대화를 시작하면 연결돼요.<br/>잠시 이 창을 열어두세요.</EmptyDescription></EmptyHeader><div className="waiting-status"><LoaderCircle className="spin" size={16}/> 대기 중 {chat.waiting}명</div><button className="text-button" onClick={()=>void act('leave')} disabled={busy}>대기 취소</button></Empty>}
    {chat.state==='ended'&&<Empty className="welcome"><EmptyHeader><div className="welcome-icon"><MessageCircle size={44} strokeWidth={1.4}/></div><span className="welcome-label">SEE YOU, SOMEWHERE</span><EmptyTitle className="welcome-title">이번 대화는<br/>여기까지.</EmptyTitle><EmptyDescription className="welcome-description">상대가 나갔거나 연결이 끊어졌어요.<br/>새로운 이야기를 만나볼까요?</EmptyDescription></EmptyHeader><button className="start-button inline-start" onClick={()=>void act('join')} disabled={busy}><Shuffle size={18}/>새로운 상대 찾기</button></Empty>}
    {chat.state==='connected'&&<div className="messages"><div className="connection-notice"><span><Check size={14}/> {chat.peer} 님과 연결되었어요</span><p>따뜻한 인사로 대화를 시작해 주세요.</p></div>{chat.messages.length===0&&<div className="first-message"><MessageCircle size={20}/><p>첫 인사를 건네볼까요?</p><button onClick={()=>{setDraft('안녕하세요! 반가워요 :)');composer.current?.focus();}}>안녕하세요! 반가워요 :)</button></div>}{chat.messages.map(m=><div key={m.id} className={`message-row ${m.own?'own':'other'}`}>{!m.own&&<span className="mini-avatar"><Smile size={20}/></span>}<div className="message-content">{!m.own&&<span className="message-author">{chat.peer}</span>}<div className="bubble-line"><p className="message-bubble">{m.body}</p><time>{time(m.created_at)}</time></div></div></div>)}{chat.typing&&<div className="typing"><span/><span/><span/><small>{chat.peer} 님이 입력 중이에요</small></div>}<div ref={bottom}/></div>}
   </div>
   <div className="composer-zone">{error&&<div className="error-notice" role="alert"><Info size={16}/><span>{error}</span><button aria-label="오류 알림 닫기" onClick={()=>setError('')}><X size={15}/></button></div>}<div className={`composer ${chat.state!=='connected'?'disabled':''}`}><textarea ref={composer} aria-label="메시지" placeholder={chat.state==='connected'?'하고 싶은 이야기를 적어보세요…':'상대와 연결되면 메시지를 보낼 수 있어요'} value={draft} disabled={chat.state!=='connected'} maxLength={1000} rows={1} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}/><button className="send-button" aria-label="메시지 보내기" disabled={chat.state!=='connected'||!draft.trim()||busy} onClick={()=>void send()}>{busy&&chat.state==='connected'?<LoaderCircle size={19} className="spin"/>:<Send size={19}/>}</button></div><div className="composer-help"><span><LockKeyhole size={12}/> 연락처 등 개인정보 공유에 주의해 주세요.</span><span>{draft.length>0?`${draft.length}/1,000 · `:''}Enter 전송 <b>·</b> Shift + Enter 줄바꿈</span></div></div>
   </section>
  </div><footer className="site-footer"><span>© 2026 여운</span><span>낯선 사이에도, 존중은 가까이.</span><button onClick={()=>setGuide(true)}><ShieldCheck size={14}/> 안전한 대화 안내</button></footer></main>
  <Dialog open={guide} onOpenChange={setGuide}><DialogContent className="guide-dialog"><DialogHeader><DialogTitle>서로에게 좋은 여운을 남겨주세요.</DialogTitle><DialogDescription>닉네임 하나로 시작하는 1:1 텍스트 대화</DialogDescription></DialogHeader><div className="guide-content"><h3>대화는 이렇게 시작해요</h3><ol><li>2~12자의 닉네임을 정해 주세요.</li><li>대화 시작하기를 누르면 대기 중인 사람과 연결돼요.</li><li>다음 상대 찾기로 새 대화를 시작할 수 있어요.</li></ol><h3>편안한 대화를 위한 약속</h3><p>욕설, 괴롭힘, 성적인 요구와 광고는 삼가 주세요. 주소, 연락처, 계좌 정보는 알려주지 마세요. 불편한 대화는 언제든 나갈 수 있어요.</p><h3>대화와 연결</h3><p>대화 종료 시 서버의 메시지가 삭제되며, 이전 대화는 복구할 수 없어요. 메시지 전달을 위해 대화 중에는 서버에 임시 저장돼요. 상대의 화면 캡처까지 막을 수는 없어요.</p><p>창을 닫거나 연결이 약 45초 동안 끊기면 대화가 종료돼요. 대기자가 없으면 새로운 사람이 들어올 때까지 기다려 주세요.</p></div></DialogContent></Dialog>
  <AlertDialog open={!!confirm} onOpenChange={v=>{if(!v)setConfirm(null);}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{confirm==='next'?'새로운 상대를 찾을까요?':'대화를 종료할까요?'}</AlertDialogTitle><AlertDialogDescription>현재 대화가 종료되고 메시지가 삭제돼요. 이전 대화로 돌아갈 수 없어요.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>계속 대화하기</AlertDialogCancel><AlertDialogAction onClick={()=>{const action=confirm;setConfirm(null);if(action)void act(action);}}>{confirm==='next'?'다음 상대 찾기':'대화 종료'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </div>;
}
