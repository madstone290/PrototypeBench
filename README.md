# PrototypeBench

PrototypeBench는 웹 프로토타입을 띄워 놓고 옆 패널에서 화면과 상태를 바꿔 볼 수 있는 도구입니다. 결제 실패 화면 하나 보려고 로그인부터 다시 누르거나, 로딩 화면 보려고 코드를 고치지 않아도 됩니다.

프로토타입 코드에 화면 목록과 바꿀 값을 적어 두면 그걸 읽어서 화면 트리와 설정 패널을 만듭니다. 일반 HTML과 React에서 쓸 수 있습니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/workbench-dark.png">
  <img src="docs/images/workbench-light.png" alt="PrototypeBench 화면">
</picture>

## 기능

- 화면 트리에서 고르면 그 화면으로 바로 이동합니다. 로그인이 필요한 화면은 로그인된 상태로 엽니다.
- 로딩, 오류, 품절 같은 값을 패널에서 바꿉니다. 프로토타입 안에서 바뀐 값도 패널에 반영됩니다.
- 자주 쓰는 값 조합은 프리셋으로 묶을 수 있습니다.
- 이동, 클릭, 값 변경이 히스토리에 남고 원하는 시점으로 되돌릴 수 있습니다.
- 화면 간 이동 경로를 흐름도로 볼 수 있습니다.
- 모바일, 태블릿, 데스크톱 크기를 지원합니다.

![사용 예시](docs/images/demo.gif)

## 다운로드

[Releases](https://github.com/madstone290/PrototypeBench/releases/latest)에서 `PrototypeBench.html`을 받아 Chrome이나 Edge로 엽니다. 설치할 것은 없습니다.

연결해 볼 프로토타입이 없으면 `example.html`과 `prototypebench-sdk.js`도 같은 폴더에 받은 뒤, 새 연결에 `example.html`의 전체 경로를 입력하세요.

```
C:\Downloads\example.html
```

## 프로토타입 연결하기

### HTML

`prototypebench-sdk.js`를 불러와서 화면과 값을 선언합니다.

```html
<!doctype html>
<meta charset="utf-8">
<h1 id="title"></h1>
<button id="move"></button>

<script src="prototypebench-sdk.js"></script>
<script>
  const { createBench, field } = PrototypeBench;

  const bench = createBench({
    app: { name: '예제' },
    entry: 'login',
    global: { userName: field.text('사용자 이름', '김민지') },
    screens: [
      { id: 'login', title: '로그인', links: ['home'] },
      { id: 'home', title: '홈', links: ['login'], state: { empty: field.boolean('빈 화면') } },
    ],
  });

  const title = document.querySelector('#title');
  const move = document.querySelector('#move');

  function render() {
    if (bench.getSnapshot().screen === 'login') {
      title.textContent = '로그인';
      move.textContent = '로그인하기';
      move.onclick = () => bench.go('home');
    } else {
      title.textContent = bench.screenState('home').empty ? '내용이 없습니다' : `${bench.global('userName')}님, 안녕하세요`;
      move.textContent = '로그아웃';
      move.onclick = () => bench.go('login');
    }
  }

  bench.subscribe(render); // 화면이나 값이 바뀔 때마다 호출
  render();
  bench.start();
</script>
```

`global`은 앱 전체에서 쓰는 값이고, `state`는 그 화면에서만 쓰는 값입니다.

### React

```sh
npm install https://github.com/madstone290/PrototypeBench/releases/download/v0.2.0/prototypebench-sdk-0.2.0.tgz
```

npm에는 아직 올리지 않아서 릴리스 파일로 설치합니다.

```ts
// bench.ts
import { createBench, field } from '@prototypebench/sdk';

export const bench = createBench({
  app: { name: '예제' },
  entry: 'login',
  global: { loggedIn: field.boolean('로그인 상태') },
  screens: [
    { id: 'login', title: '로그인', links: ['home'] },
    {
      id: 'home',
      title: '홈',
      links: ['login'],
      enterWith: { loggedIn: true }, // 트리에서 바로 들어올 때 적용할 값
      state: { loading: field.boolean('불러오는 중') },
    },
  ],
});

bench.start();
```

```tsx
// App.tsx
import { useCurrentScreen, useScreenState } from '@prototypebench/sdk/react';
import { bench } from './bench';

export default function App() {
  const screen = useCurrentScreen(bench);
  const [home] = useScreenState<{ loading: boolean }>(bench, 'home');

  if (screen === 'login') {
    return <button onClick={() => bench.go('home', { global: { loggedIn: true } })}>로그인</button>;
  }
  return <p>{home.loading ? '불러오는 중...' : '홈'}</p>;
}
```

개발 서버를 띄우고 새 연결에 주소(`http://localhost:5173` 등)를 입력하면 됩니다.

### 코딩 에이전트로 연결하기

Claude Code 같은 코딩 에이전트를 쓴다면 프로토타입 폴더에서 아래 프롬프트를 실행하세요. "패널에서 바꿀 값"은 자기 앱에 맞게 고칩니다.

```text
이 프로토타입을 PrototypeBench에 연결해 줘.

먼저 아래 문서를 읽어 줘.
- https://raw.githubusercontent.com/madstone290/PrototypeBench/main/README.md
- https://raw.githubusercontent.com/madstone290/PrototypeBench/main/docs/adapter.md

패널에서 바꿀 값
- 앱 전체: 로그인 여부, 사용자 이름
- 모임 목록: 목록 상태(불러오는 중, 빈 목록, 불러오기 실패)
- 모임 상세: 마감 여부

- 앱에 있는 화면을 모두 선언하고, links에는 실제로 이동할 수 있는 화면만 넣어 줘.
- 값을 바꾸면 지금 있는 화면이 바뀌게 연결해 줘. 보여 주기용 화면을 따로 만들지 마.
- 디자인과 기존 동작은 그대로 둬.

끝나면 타입 검사와 빌드를 하고, 화면마다 바로 이동되는지와 값을 바꾸면 화면이 바뀌는지 확인해서 알려 줘.
```

작성 요령과 연결한 뒤에 쓸 프롬프트는 [프롬프트 예시](docs/prompts.md)에 있습니다.

### 나머지 설정

라우터 연동, 프리셋, 값 잠금 같은 나머지 설정은 [어댑터 문서](docs/adapter.md)를, 전체 코드는 [데모 앱](apps/demo/src/bench.ts)을 참고하세요.

## 주의사항

- 프로토타입을 iframe으로 띄우기 때문에 `X-Frame-Options`나 CSP로 막아 둔 페이지는 연결할 수 없습니다.
- 프로토타입을 외부에 배포할 때는 [`allowedOrigins`](docs/adapter.md#allowedorigins)를 지정하거나 `bench.start()`를 빼 주세요. 지정하지 않으면 iframe으로 띄운 아무 페이지나 값을 바꿀 수 있습니다.
- Firefox와 Safari에서는 테스트하지 않았습니다.
- 1.0 전까지는 API가 바뀔 수 있습니다.

## 문서

- [워크벤치 사용법](docs/guide.md)
- [어댑터](docs/adapter.md)
- [프롬프트 예시](docs/prompts.md)
- [통신 프로토콜](docs/protocol.md)

## 개발

Node.js 22.12 이상이 필요합니다.

```sh
npm install
npm run dev
```

워크벤치는 5180, 데모 앱은 5181 포트에서 실행됩니다.

```sh
npm test
npm run typecheck
npm run release   # release 폴더에 배포 파일 생성
```

## 라이선스

[MIT](LICENSE)

`PrototypeBench.html`에는 React, Lucide, Pretendard가 포함되어 있습니다. 각 라이선스는 파일 맨 아래에 있습니다.
