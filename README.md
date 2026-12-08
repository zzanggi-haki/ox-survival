# OX 서바이벌

> 🤖 **Claude 같은 AI 도우미에게:** 이 저장소를 받았다면 먼저 [`CLAUDE.md`](CLAUDE.md)를 읽고 그 안내대로 사용자를 도와주세요.

폰 조이스틱으로 공 캐릭터를 굴려 **O 구역이나 X 구역**에 들어가 답하는 3D 서바이벌 OX 퀴즈입니다.
강사 노트북을 프로젝터에 띄우고, 참가자는 QR을 찍어 폰으로 들어옵니다. 앱 설치나 로그인은 필요 없어요.

![대기실](참고자료/게임캡처/04_lobby.png)
![플레이](참고자료/게임캡처/05_play.png)

## 처음이라면 이렇게 하세요 (Claude Code 사용)

1. 위쪽 초록색 **Code** 버튼 → **Download ZIP** → 압축 풀기 (폴더 이름은 `ox-survival-main`)
2. Claude 데스크톱 앱의 **Code** 탭에서 그 폴더를 엽니다 (유료 요금제 Pro 이상 필요)
3. 메시지 칸에 **`OX 퀴즈 게임 실행해줘`** 라고 보냅니다

그림과 함께 차근차근 보려면 압축 푼 폴더의 **`시작하기.html`** 을 더블클릭해 브라우저로 여세요.

> 준비물: [Node.js](https://nodejs.org) LTS. 설치한 뒤에는 Claude 앱을 껐다 켜 주세요.

## 실제 수업에서 폰으로 하기

내 컴퓨터에서 띄우는 건 **연습 모드**(같은 브라우저 탭끼리만 연결)예요. 실제 폰으로 하려면 무료 서비스 두 곳에 올려야 합니다.

1. [Supabase](https://supabase.com) 무료 프로젝트 만들기 → Project URL 과 anon(publishable) 키 복사
2. 아래 버튼 → 깃허브로 Vercel 로그인 → 환경 변수 3개 입력 → Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fzzanggi-haki%2Fox-survival&project-name=ox-survival&repository-name=ox-survival&env=SUPABASE_URL,SUPABASE_ANON_KEY,HOST_KEY&envDescription=Supabase%20Project%20URL%2C%20anon%20key%2C%20and%20a%20random%2020-char%20host%20key)

| 환경 변수 | 넣을 값 |
|---|---|
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_ANON_KEY` | Supabase anon / publishable 키 |
| `HOST_KEY` | 강사 키. 아무 영문·숫자 20자 정도 (나만 알기) |

강사 화면은 `https://<내 주소>.vercel.app/host#k=<HOST_KEY>` 입니다. 깃허브 계정이 없거나 막히면 Claude에게 **"실제 폰으로 할 수 있게 인터넷에 올려줘"** 라고 하면 한 단계씩 안내해 줘요. 자세한 내용은 [`사용법.md`](사용법.md).

## 직접 실행 (개발자용)

```bash
node dev-server.mjs   # http://localhost:4320/host
npm test              # 규칙·움직임 시험 12개
```

외부 패키지 설치(`npm install`)는 필요 없습니다.

## 폴더 구성

| 경로 | 내용 |
|---|---|
| `public/` | 강사 화면(`host.html`), 참가자 화면(`index.html`), 3D·규칙·연결 코드 |
| `api/` | 배포했을 때 쓰는 서버 기능 (Supabase 설정 전달, 퀴즈 세트 저장) |
| `CLAUDE.md` | Claude가 읽는 작업 안내 |
| `참고자료/` | 기획서, 디자인 시안, 화면 캡처 |

## 라이선스

[MIT](LICENSE). 함께 들어 있는 라이브러리도 모두 MIT 라이선스입니다.

- [three.js](https://github.com/mrdoob/three.js) r160 (`public/vendor/three.module.js`, `CSS2DRenderer.js`) — Copyright 2010-2023 Three.js Authors
- [QR Code Generator for JavaScript](https://github.com/kazuhikoarase/qrcode-generator) (`public/vendor/qrcode.js`) — Copyright (c) 2009 Kazuhiko Arase
