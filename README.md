# 여운 · 랜덤채팅

닉네임으로 입장해 다른 사용자와 무작위로 연결되는 1:1 텍스트 채팅 웹 애플리케이션입니다.

**운영 사이트:** https://yeoun-random-chat.posiheart.chatgpt.site/

## 주요 기능

- 2~12자 닉네임으로 입장 및 무작위 닉네임 생성
- 대기 중인 실제 사용자 간 1:1 무작위 매칭
- 메시지 전송, 상대방 입력 중 표시, 접속·대기 인원 표시
- 다음 상대 찾기, 대기 취소, 대화 종료
- 종료 처리 시 해당 방의 서버 메시지 삭제
- 모바일·데스크톱 반응형 화면과 한국어 UI

자동 응답 봇은 없습니다. 두 명 이상이 대화를 시작해야 연결됩니다. 직전 상대와의 즉시 재매칭을 제외하므로 두 명만 접속한 상태에서 ‘다음 상대 찾기’를 누르면 다른 사용자가 들어올 때까지 대기할 수 있습니다.

## 기술 구성

| 영역 | 구성 |
| --- | --- |
| 화면 | React 19, TypeScript, Tailwind CSS 4, Radix UI, Lucide |
| 앱 실행 | Vinext / Vite, Next.js App Router 호환 구조 |
| 서버 | Cloudflare Workers 호환 API |
| 데이터베이스 | Cloudflare D1 (SQLite) |
| 스키마·마이그레이션 | Drizzle |
| 운영 배포 | ChatGPT Sites |

채팅 상태와 메시지는 약 **1.4초 간격 HTTP 폴링**으로 갱신합니다. 연결 상태가 약 45초 동안 갱신되지 않은 상대는 후속 요청에서 연결 종료로 처리합니다. WebSocket 서버는 사용하지 않습니다.

## 로컬 실행

### 1. 준비

Node.js **22.13.0 이상**, npm, Git이 필요합니다. 처음 복제한 프로젝트는 Windows, macOS, Linux에서 사용할 수 있는 portable 실행 모드로 동작합니다.

```bash
git clone https://github.com/posiheart/yeoun-random-chat.git
cd yeoun-random-chat
npm ci
```

### 2. 빌드 및 로컬 데이터베이스 초기화

첫 빌드가 로컬 D1 설정을 포함한 `dist/server/wrangler.json`을 생성합니다.

```bash
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_robust_marvel_boy.sql
```

마이그레이션은 새 로컬 데이터베이스에 한 번 적용합니다. 이미 적용한 파일을 다시 실행하면 테이블 중복 오류가 발생할 수 있습니다. 이 명령은 로컬 데이터베이스만 변경합니다.

### 3. 실행

```bash
npm run dev
```

기본 개발 주소는 `http://localhost:5173`입니다. 실제 포트와 주소는 실행 로그를 확인하세요. 빌드된 Worker를 실행하려면 `npm start`를 사용할 수 있습니다.

다른 브라우저나 별도의 시크릿 창을 열어 각각 ‘대화 시작하기’를 누르면 매칭을 확인할 수 있습니다.

## 주요 파일

| 경로 | 역할 |
| --- | --- |
| `app/page.tsx` | 닉네임, 채팅 화면, 폴링, 전송·종료 동작 |
| `app/globals.css` | 데스크톱·모바일 스타일 |
| `app/api/chat/route.ts` | 매칭, 메시지 전송, 상태 조회, 종료 API |
| `lib/chat/db.ts` | D1 바인딩 접근 |
| `db/schema.ts` | 세션·메시지 테이블 정의 |
| `drizzle/` | 생성된 SQL 마이그레이션과 메타데이터 |
| `build/` | Worker 및 Sites 빌드 통합 |
| `.openai/hosting.json` | 기존 Sites 프로젝트와 D1 바인딩 설정 |

## 채팅 동작

1. 서버가 무작위 세션 토큰을 발급하고 해시를 저장합니다.
2. 입장한 사용자는 대기 상태가 됩니다.
3. 대기자 중 한 명을 선택하고 D1 배치 트랜잭션으로 같은 방에 연결합니다.
4. 각 브라우저가 폴링하여 메시지와 상대방 입력 상태를 갱신합니다.
5. 대화 종료 또는 다음 상대 찾기를 요청하면 기존 방을 종료하고 메시지를 삭제합니다.

`GET /api/chat`은 접속·대기 인원을 반환합니다. `POST /api/chat`은 `join`, `poll`, `send`, `leave`, `next` 액션을 처리합니다. 발급받은 토큰은 후속 요청의 `Authorization: Bearer <token>` 헤더에 전달합니다.

메시지는 최대 1,000자이며 최근 200개를 조회합니다. 메시지 ID로 재시도 시 중복 저장을 방지하고, 세션과 방 참여 상태를 확인한 뒤 전송을 허용합니다.

## 데이터 보관

메시지 전달을 위해 대화 중 메시지는 D1에 임시 저장됩니다. 명시적 종료 시 삭제하며, 끊어진 연결과 오래된 데이터 정리는 후속 API 요청 때 수행됩니다. 모든 사용자가 동시에 떠난 경우에는 다음 요청 전까지 데이터가 남을 수 있습니다. 별도의 정시 삭제 스케줄은 없습니다.

브라우저의 `sessionStorage`에는 세션 토큰, `localStorage`에는 기기별 닉네임 설정을 보관합니다. 실제 채팅 상태와 메시지는 서버에서 관리합니다.

## 개발 명령

```bash
npx tsc --noEmit     # TypeScript 검사
npm run build       # 배포용 Worker 빌드
npm run db:generate # 스키마 변경 후 마이그레이션 생성
```

실제 운영에 적용한 마이그레이션은 수정하지 않고 새 마이그레이션을 추가합니다.

## 배포와 저장소 관계

이 저장소는 현재 운영 중인 Sites 프로젝트의 소스 사본입니다. GitHub에 커밋해도 운영 사이트가 자동 변경되지는 않습니다. 운영 사이트 반영은 별도의 Sites 배포가 필요합니다.

서버와 D1이 필요한 애플리케이션이므로 GitHub Pages에 정적 파일만 올리는 방식으로는 채팅 기능이 실행되지 않습니다. `.openai/hosting.json`에는 기존 사이트의 프로젝트 식별자가 있으며 인증키는 포함하지 않습니다.

환경변수 파일, 토큰, 실제 데이터베이스, `node_modules`, 빌드 결과 및 실행 캐시는 저장소에 포함하지 않습니다. 포함된 외부 구성요소의 라이선스 고지는 해당 파일에 보존되어 있습니다.
