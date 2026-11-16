# 군 비서 (Military Secretary)

군 생활의 일정, 자기계발, 자산 내역과 일기를 관리하는 개인용 웹 앱입니다.

## 실행하기

```bash
npm install
npm run dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000)을 여세요.

다른 기기에서 개발 서버에 접속하려면 `next.config.ts`의 `allowedDevOrigins`에 서버 PC의 IP 주소를 등록하고 서버를 다시 시작하세요. IP 주소가 바뀌면 이 값도 업데이트해야 합니다.

## 기능

- 입대일과 전역 예정일에 따른 복무, 진행률 및 남은 기간 계산
- 월간 달력에서 날짜별 일정 확인, 날짜를 눌러 일정·할 일 추가, 완료 처리 및 삭제
- 공부·운동 시간 기록과 주간 그래프 및 월간 요약
- 수입·지출 기록, 월간 합계와 잔액
- 날짜·기분별 일기 작성 및 삭제
- 모바일 화면과 MongoDB 데이터 동기화

## MongoDB 연결

MongoDB 연결 문자열은 보안을 위해 웹 화면이나 브라우저 저장소에 입력하지 않습니다. 서버 환경 변수로 설정합니다.

1. 프로젝트 루트에서 `.env.example`을 복사해 `.env.local` 파일을 만듭니다.
2. MongoDB Atlas에서 데이터베이스 사용자와 클러스터를 준비하고, 연결 문자열을 `MONGODB_URI`에 입력합니다. Atlas Network Access에서 앱이 실행되는 IP의 접근을 허용해야 합니다.
3. `APP_PASSWORD`를 개인 로그인 비밀번호로 바꿉니다.
4. `SESSION_SECRET`을 32자 이상의 무작위 값으로 바꿉니다. PowerShell에서는 아래 명령으로 만들 수 있습니다.

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

5. 개발 서버를 다시 시작한 뒤 앱 비밀번호로 로그인합니다. 앱 데이터는 MongoDB에 자동으로 동기화됩니다.

`MONGODB_DB`는 데이터베이스 이름이며 기본값은 `military_secretary`입니다. MongoDB가 설정되지 않은 동안에는 기존처럼 현재 브라우저에만 저장됩니다. MongoDB를 처음 연결할 때 저장된 브라우저 데이터가 비어 있는 DB로 한 번 복사됩니다. 이후에는 MongoDB 데이터가 우선 사용됩니다.

Node.js DNS가 Windows 시스템 DNS와 다르게 동작하는 네트워크에서는 `MONGODB_DNS_SERVERS`에 현재 네트워크의 DNS 서버 IP를 쉼표로 구분해 지정할 수 있습니다. 이 값은 앱 서버 프로세스에서만 사용됩니다.

`.env.local`은 Git에 추가하지 마세요. MongoDB URI에는 비밀번호가 포함되므로 공유하거나 클라이언트 코드에 넣지 마세요. 이 앱은 한 명의 소유자가 사용하는 단일 비밀번호 로그인 구조이므로, 공개 배포 시에는 강한 비밀번호와 HTTPS를 사용하고 MongoDB Atlas의 네트워크 접근도 제한하세요.

## 개인정보 안내

군사기밀, 부대 내부 정보, 작전·근무 관련 정보는 입력하지 마세요. 앱은 실제 군 내부 시스템이나 군사정보와 연동하지 않습니다. 자산 기능에는 금융 계정·카드 정보를 입력하지 말고 직접 기록한 금액만 저장하세요.

MongoDB 연결 전에는 데이터가 브라우저 `localStorage`에 저장되므로, 브라우저 데이터를 지우면 기록도 사라질 수 있습니다. MongoDB를 사용하면 앱 비밀번호 로그인 후 복무 정보와 앱 데이터가 MongoDB에 저장됩니다.

## 기술 스택 및 확인 명령

- Next.js App Router, React, TypeScript, Tailwind CSS 4
- MongoDB Node.js Driver, Lucide React

```bash
npm run lint
npm run build
```
