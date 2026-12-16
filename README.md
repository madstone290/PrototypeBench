# PrototypeBench

**웹 프로토타입의 모든 화면과 상태를 한곳에서 꺼내 보는 워크벤치입니다.**

로그인부터 다시 누르지 않아도 원하는 화면으로 바로 들어가고, "불러오는 중", "네트워크 오류", "품절" 같은 상태를 스위치로 켜고 끄며, 지나온 흐름을 기록으로 되돌려 봅니다.

<sub>PrototypeBench is a workbench for web app prototypes: jump to any screen, flip its states from a panel, and replay the flow. The interface and docs are in Korean.</sub>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/workbench-dark.png">
  <img src="docs/images/workbench-light.png" alt="워크벤치 화면. 왼쪽에 화면 목록, 가운데에 카페 주문 프로토타입, 오른쪽에 설정 패널이 있다.">
</picture>

| 왼쪽 | 가운데 | 오른쪽 |
|---|---|---|
| 화면 목록과 검색 | 실제로 동작하는 프로토타입, 흐름도 | 화면·앱 전체 설정, 히스토리 |

## 왜 만들었나요

프로토타입이 커지면 만드는 일보다 **보여 주고 확인하는 일**이 번거로워집니다.

- 결제 오류 화면 하나를 보려고 로그인, 메뉴, 장바구니를 매번 다시 거칩니다.
- 빈 목록, 로딩, 오류 같은 상태는 코드를 고쳐야만 볼 수 있습니다.
- 리뷰 중에 "방금 그 화면"으로 돌아가기 어렵습니다.

PrototypeBench는 프로토타입 안에 화면과 값을 선언하는 작은 **어댑터**를 두고, 그 선언으로 탐색 목록, 설정 패널, 흐름도, 히스토리를 만듭니다. 앱은 원래대로 동작하고, 워크벤치 밖에서 열면 평소의 프로토타입입니다.

![화면으로 바로 들어가서 로딩, 네트워크 오류, 다크 모드를 켜고 끄고, 앱 안에서 메뉴를 담은 뒤 히스토리를 보는 과정](docs/images/demo.gif)

## 주요 기능

- **화면 바로 진입**: 목록이나 흐름도에서 화면을 누르면 필요한 로그인 상태까지 맞춰서 바로 들어갑니다. 검색으로 화면과 선택 값을 찾을 수도 있습니다.
- **양방향 설정 패널**: 값을 바꾸면 화면이 바로 바뀌고, 앱에서 조작하면 패널 값이 따라 바뀝니다.
- **프리셋**: "빈 장바구니", "품절"처럼 자주 보는 값 조합을 이름 하나로 고릅니다.
- **의미 없는 값 정리**: 지금 쓸 수 없는 값은 이유와 함께 잠그거나 숨깁니다.
- **히스토리**: 이동, 클릭, 값 변경을 기록하고 원하는 시점으로 되돌립니다.
- **흐름도**: 선언한 이동 경로와 실제로 지나온 길을 한 그림에 겹쳐 보여 줍니다. 선언과 다르게 움직인 이동도 찾아 줍니다.
- **화면 크기**: 모바일, 태블릿, 데스크톱 크기로 바꿔 봅니다.

<table>
  <tr>
    <td width="70%" valign="top"><img src="docs/images/flow.png" alt="흐름도. 로그인, 메뉴, 메뉴 상세, 장바구니로 지나온 길이 보라색으로 표시되어 있다."></td>
    <td valign="top"><img src="docs/images/history.png" alt="히스토리. 이동과 클릭, 값 변경이 시간순으로 적혀 있고 줄마다 되돌리기 버튼이 있다."></td>
  </tr>
  <tr>
    <td>흐름도: 보라색이 직접 지나온 길</td>
    <td>히스토리: ↩로 그 시점으로 복귀</td>
  </tr>
</table>

자세한 조작은 [사용 안내](docs/guide.md)에 있습니다.

## 바로 써 보기

### 파일로 열기 (설치 없음)

1. [최신 릴리스](https://github.com/madstone290/PrototypeBench/releases/latest)에서 `PrototypeBench.html`, `example.html`, `prototypebench-sdk.js`를 받아 한 폴더에 둡니다.
2. `PrototypeBench.html`을 Chrome이나 Edge로 엽니다.
3. **새 연결**에 `example.html`의 전체 경로를 붙여 넣고 **연결**을 누릅니다. Windows 탐색기의 **경로로 복사** 결과를 따옴표째 넣어도 됩니다.

### 카페 주문 데모 실행하기

Node.js 22.12 이상이 필요합니다.

```bash
git clone https://github.com/madstone290/PrototypeBench.git
cd PrototypeBench
npm install
npm run dev
```

<http://localhost:5180>을 열면 데모 프로토타입(<http://localhost:5181>)에 연결된 워크벤치가 나옵니다.

## 내 프로토타입 연결하기

연결에는 프로토타입 코드에 어댑터를 추가하는 작업이 필요합니다. 주소만 넣어서는 화면 목록과 설정이 나오지 않습니다.

### HTML 프로토타입

`prototypebench-sdk.js`를 HTML과 같은 폴더에 두고 화면과 값을 선언합니다. 아래는 그대로 저장해서 열 수 있는 전체 파일입니다.

```html
<!doctype html>
<meta charset="utf-8">
<h1 id="title"></h1>
<button id="move"></button>

<script src="prototypebench-sdk.js"></script>
<script>
  const { createBench, field } = PrototypeBench;

  const bench = createBench({
    app: { name: '내 프로토타입' },
    entry: 'login',                                   // 처음 화면
    global: { userName: field.text('사용자 이름', '김민지') },  // 앱 전체 값
    screens: [
      { id: 'login', title: '로그인', links: ['home'] },
      { id: 'home', title: '홈', links: ['login'],
        state: { empty: field.boolean('빈 화면') } },   // 이 화면의 값
    ],
  });

  const title = document.querySelector('#title');
  const move = document.querySelector('#move');

  function render() {
    const atHome = bench.getSnapshot().screen === 'home';
    const { empty } = bench.screenState('home');
    title.textContent = !atHome ? '로그인' : empty ? '아직 아무것도 없어요' : `${bench.global('userName')}님, 안녕하세요`;
    move.textContent = atHome ? '로그아웃' : '로그인';
    move.onclick = () => bench.go(atHome ? 'login' : 'home');
  }

  bench.subscribe(render);   // 화면이나 값이 바뀌면 다시 그립니다
  render();
  bench.start();             // 워크벤치와 연결합니다
</script>
```

### React 프로젝트

SDK를 설치합니다. npm 저장소가 아니라 릴리스 파일에서 설치합니다.

```bash
npm install https://github.com/madstone290/PrototypeBench/releases/download/v0.2.0/prototypebench-sdk-0.2.0.tgz
```

`src/bench.ts`에 어댑터를 선언합니다.

```ts
import { createBench, field } from '@prototypebench/sdk';

export const bench = createBench({
  app: { name: '내 프로토타입' },
  entry: 'login',
  global: { loggedIn: field.boolean('로그인 상태') },
  screens: [
    { id: 'login', title: '로그인', links: ['home'] },
    {
      id: 'home',
      title: '홈',
      links: ['login'],
      enterWith: { loggedIn: true },        // 이 화면으로 바로 들어올 때 함께 맞출 전역 값
      state: {
        loading: field.boolean('불러오는 중'),
        list: field.select('목록', ['filled', 'empty'], 'filled'),
      },
    },
  ],
});

bench.start();
```

컴포넌트에서는 훅으로 화면과 값을 읽고 씁니다.

```tsx
import { useCurrentScreen, useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench } from './bench';

export default function App() {
  return useCurrentScreen(bench) === 'home' ? <Home /> : <Login />;
}

function Login() {
  const [, setLoggedIn] = useGlobal(bench, 'loggedIn');
  return (
    <button
      onClick={() => {
        setLoggedIn(true);
        bench.go('home');
      }}
    >
      로그인
    </button>
  );
}

function Home() {
  const [state, set] = useScreenState<{ loading: boolean; list: 'filled' | 'empty' }>(bench, 'home');
  if (state.loading) return <p>불러오는 중…</p>;
  return (
    <>
      <p>{state.list === 'empty' ? '아직 담은 것이 없어요' : '아메리카노, 카페 라테'}</p>
      <button onClick={() => set('list', 'empty')}>비우기</button>
    </>
  );
}
```

개발 서버를 켜고, 워크벤치의 **새 연결**에 그 주소(예: `http://localhost:5173`)를 넣습니다. 이미 쓰는 라우터가 있다면 [라우터와 연결하기](docs/adapter.md#라우터와-연결하기)를 보세요. 실제 앱 규모의 예시는 [데모의 어댑터](apps/demo/src/bench.ts)에 있습니다.

## 알아둘 점

- **버전 0.x입니다.** 어댑터 API가 바뀔 수 있으니 릴리스 파일의 버전을 고정해서 쓰세요.
- **브라우저**: Chrome과 Edge에서 확인했습니다. Firefox와 Safari는 확인하지 않았습니다.
- **iframe**: 워크벤치는 프로토타입을 iframe에 띄웁니다. `X-Frame-Options`나 CSP `frame-ancestors`로 막은 페이지는 열리지 않습니다.
- **데이터**: 워크벤치는 서버가 없습니다. 히스토리와 최근 연결은 쓰고 있는 브라우저에만 저장됩니다.
- **보안**: 프로토타입을 공개된 곳에 배포한다면 [`allowedOrigins`](docs/adapter.md#조종할-수-있는-곳-제한하기)로 조종할 수 있는 워크벤치 주소를 정하거나, 배포판에서 `bench.start()`를 부르지 마세요.

## 문서

| 문서 | 내용 |
|---|---|
| [사용 안내](docs/guide.md) | 워크벤치 화면 구성과 조작 |
| [어댑터 작성](docs/adapter.md) | 화면·값 선언, 라우터 연결, 프리셋, 잠금, 상태 저장 |
| [프로토콜](docs/protocol.md) | SDK 없이 직접 연결할 때의 메시지 형식 |

## 개발

```
packages/sdk      어댑터 SDK (프로토콜, 상태 저장소, React 훅)
apps/workbench    워크벤치 (React, TypeScript, Vite)
apps/demo         데모 프로토타입 (카페 주문 앱)
```

| 명령 | 내용 |
|---|---|
| `npm run dev` | 워크벤치와 데모를 함께 실행 |
| `npm test` | 단위 테스트 |
| `npm run typecheck` | 타입 검사 |
| `npm run build` | 워크벤치와 데모 빌드 |
| `npm run release` | 배포용 파일 4개를 `release` 폴더에 생성 |

`VITE_PROTOTYPE_URL` 환경 변수로 개발 서버의 워크벤치가 처음 열 프로토타입 주소를 바꿀 수 있습니다.

## 라이선스

[MIT](LICENSE). `PrototypeBench.html`에는 React(MIT), Lucide(ISC), Pretendard(OFL 1.1)가 들어 있고, 각 라이선스 전문은 파일 끝에 있습니다.
