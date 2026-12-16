# PrototypeBench (프로토타입 워크벤치)

완성된 웹 앱 프로토타입을 연결해 화면을 자유롭게 오가고, 화면의 상태·조건을 바꿔 가며 워크플로우를 확인하는 전용 도구.

| 좌측 | 가운데 | 우측 |
|---|---|---|
| 화면 트리 | 프로토타입 렌더링 / 흐름도 | 설정 패널 / 히스토리 |

## 빠르게 시작하기

```powershell
npm install
npm run dev
```

- 워크벤치: http://localhost:5180
- 데모 프로토타입(카페 주문 앱): http://localhost:5181

워크벤치는 처음에 데모 프로토타입에 연결된다. 다른 프로토타입은 상단 주소 칸에 URL을 넣고 **연결**을 누른다(주소를 고치기 전에는 같은 버튼이 **새로고침**이다).

## 기능

### 두 가지 진입 방식
- **진입점부터 탐색**: 가운데 화면에서 버튼을 누르고 이동하며 앱을 실제처럼 사용한다. 툴바의 **재시작**은 모든 값을 기본값으로 되돌리고 진입 화면부터 다시 시작한다. 페이지는 다시 불러오지 않는다.
- **화면 바로 진입**: 트리(또는 흐름도)에서 화면을 누르면 그 화면으로 바로 넘어간다. 그 화면의 값은 기본값으로 돌아가고, 어댑터에 선언한 `enterWith` 전역 값(예: 로그인 상태)이 적용된다.

### 좌측 탐색창 (보기 두 가지 + 검색)
- **검색**: 화면 이름과 하위 상태(선택 값) 이름으로 찾는다. 상태 결과를 누르면 그 화면으로 들어가 그 상태로 맞춘다. Enter는 첫 결과로 진입한다.
- **그룹별**: 어댑터에 선언한 그룹/폴더 구조 그대로 모든 화면을 한 번씩 보여 준다.
- **이동 흐름**: IDE 파일 탐색기처럼, 외부에서 들어올 수 있는 화면(진입점)을 루트에 두고 각 화면에서 이동할 수 있는 화면을 하위로 펼친다. 같은 화면이 여러 부모 아래 나올 수 있고, 이미 그 경로 위쪽에 있는 화면은 순환(↷)으로 표시하고 더 펼치지 않는다. 앱에서 이동한 현재 화면이 접혀 있으면 가장 짧은 경로를 자동으로 펼친다. 키보드(↑↓ 이동, → 펼치기, ← 접기/부모로, Enter 진입)로도 다룰 수 있다.

### 설정 패널
- **현재 화면**과 **앱 전체** 값을 나눠 보여 준다. 앱 전체 값은 화면을 옮겨도 유지된다.
- 값 종류: 켜고 끄기, 선택, 숫자, 텍스트, JSON(목록·객체).
- **양방향 동기화**
  - 패널 값을 바꾸면 화면이 즉시 다시 그려진다.
  - 화면에서 조작해 값이 바뀌면 패널 값도 따라 바뀐다.
  - 화면이 이동하면 트리 선택과 패널이 현재 화면을 따라간다.
- 값마다 **기본값** 되돌리기, 화면 단위 **모두 기본값**이 있다.
- 지금 상태에서 의미 없는 값은 어댑터가 정한 대로 흐리게 비활성화하고 이유를 보여 주거나 숨긴다(`fieldStates`).

### 어댑터 점검
- 어댑터 선언에 문제가 있으면 "응답 없음" 대신 오류 내용을 보여 준다.
- 진입점에서 닿을 수 없는 화면, 중복 링크, 어댑터가 보낸 경고를 우측 패널 위 "어댑터 경고"에 모은다.
- 프로토타입에서 실제로 일어난 이동 중 어댑터 links에 없는 것을 히스토리("선언 안 됨")와 흐름도(주황 점선)에 표시하고, 관찰한 이동을 더한 links를 JSON으로 복사할 수 있다.

### 워크플로우 확인
- **히스토리**: 이동, 바로 진입, 클릭, 값 변경을 시간순으로 기록한다. 기록마다 출처(앱/패널)를 표시하고 마지막 기록에 "지금"을 붙인다. ↩로 그 기록 직후의 화면과 상태로 돌아가며, 되돌림 기록에는 어느 시각·화면으로 돌아갔는지 적힌다. 어댑터가 `persist`를 선언하면 시트·입력 같은 화면 전체 상태까지 되돌린다. 기록은 프로토타입 주소별로 남아서 새로고침이나 프로토타입 전환 뒤에도 이어진다(워크벤치 페이지를 새로 고치면 `persist` 상태는 빼고 남는다). 프로토타입 안에서 바뀐 값은 처음에 숨겨져 있고 **앱 내부 값 변경 보기**를 켜면 나온다(선택은 기억된다). 패널에서 바꾼 값은 항상 보인다.
- **흐름도**: 어댑터에 선언한 화면 간 연결을 모든 진입점부터 위에서 아래로 그린다. 한 층에 화면이 많으면 여러 줄로 나눈다. 현재 화면, 방문한 화면, 직접 이동한 경로를 강조하고, 열 때와 "현재 화면으로" 버튼으로 현재 화면을 가운데에 둔다. 노드를 누르면 그 화면으로 바로 진입한다.

### 기타
- 화면 크기: 모바일(390×844), 태블릿, 데스크톱, 채우기. 배율은 맞춤(영역에 맞게 축소) 또는 50·75·100%이고, 넘치면 스크롤한다.
- **새로고침**(주소 칸 옆)은 프로토타입 페이지를 다시 불러온다. 수정한 코드가 반영되고 기록은 유지된다. 주소를 고치면 버튼이 **연결**로 바뀐다.
- 주소 칸은 끝부분(포트·경로)이 보이고, 연결했던 주소를 최근 목록으로 고를 수 있다.
- 어댑터가 5초 안에 응답하지 않으면 확인할 점을 안내한다.

## 프로토타입 연결하기 (어댑터)

프로토타입 안에 SDK를 가져와 어댑터를 선언한다. 전체 예시는 [apps/demo/src/bench.ts](apps/demo/src/bench.ts)에 있다.

```ts
import { createBench, field } from '@prototypebench/sdk';

export const bench = createBench({
  app: { name: '내 앱' },
  entry: 'login',
  global: {
    loggedIn: field.boolean('로그인 상태'),
  },
  screens: [
    { id: 'login', title: '로그인', links: ['home'] },
    {
      id: 'main', title: '메인', children: [
        {
          id: 'home', title: '홈',
          state: { loading: field.boolean('불러오는 중') },
          links: ['login'],
          enterWith: { loggedIn: true },   // 바로 진입할 때 적용할 전역 값
          entryPoint: '딥링크',             // 외부 진입점이면 표시 (이동 흐름 트리의 루트)
        },
      ],
    },
  ],
  navigate: (screen) => router.push(`/${screen}`),  // 앱 라우터로 이동
});

bench.start();
router.onChange((screen) => bench.reportScreen(screen));  // 앱 라우터가 움직이면 알림
```

앱 코드에서는 값을 SDK에서 읽고 쓴다.

```ts
import { useGlobal, useScreenState } from '@prototypebench/sdk/react';

const [loggedIn, setLoggedIn] = useGlobal(bench, 'loggedIn');
const [state, set] = useScreenState<{ loading: boolean }>(bench, 'home');
bench.go('home');           // 앱 안에서 화면 이동
bench.action('결제 시도');   // 히스토리에 행동 기록 (버튼·링크 클릭은 자동 기록)
```

- 클릭 기록의 이름은 `data-bench-action` → `aria-label` → 버튼 글자 순으로 정한다.
- `persist: { save, load }`: 선언한 값 밖의 상태(시트, 입력 중인 값 등)를 저장·복원해 히스토리 되돌리기를 정확하게 한다. 화면이 다시 그려진 뒤 `bench.refresh()`를 부르면 최신 상태가 기록에 반영된다.
- `fieldStates: (snapshot) => …`: 지금 상태에서 의미 없는 값을 패널에서 비활성화하거나 숨긴다. 아래 [값 비활성화와 숨기기](#값-비활성화와-숨기기) 참고.
- `bench.subscribe((cause) => …)`: 변경 원인(`cause.via`가 `'workbench'`면 패널에서 바꾼 값)을 받는다.
- `warnings: string[]`, `bench.warn(message)`: 어댑터가 찾은 문제를 워크벤치에 보여 준다.
- `allowedOrigins: string[]`: 프로토타입을 조종할 수 있는 워크벤치 주소. 지정하지 않으면 처음 연결한 주소만 받는다.
- 선택 값 중 빈 값과 `@`로 시작하는 값은 상태 표시용으로 보고 검색에서 뺀다.
- 워크벤치 밖에서 열면 SDK는 통신 없이 일반 상태 저장소로만 동작한다.

### 값 비활성화와 숨기기

`fieldStates`는 현재 스냅샷을 받아 **평소와 다른 값만** 돌려준다. 상태가 바뀔 때마다 SDK가 다시 계산해 스냅샷에 실어 보내므로 매니페스트를 다시 보낼 필요가 없고, 히스토리에도 남지 않는다.

```ts
createBench({
  // …
  fieldStates: (s) => ({
    global: { userName: { disabled: !s.global.loggedIn && '로그인 상태에서만 쓸 수 있어요' } },
    screens: { checkout: { error: { hidden: s.screens.checkout?.processing === true } } },
  }),
});
```

- `disabled`: 이유 문자열을 권장한다. 컨트롤과 기본값 버튼이 흐려지고 아래에 이유가 나온다. `true`는 이유 없이 비활성화하고, `false`와 빈 문자열은 활성이다.
- `hidden: true`: 패널에서 아예 뺀다. 왜 없는지 알 수 없으므로 꼭 필요할 때만 쓴다.
- 비활성화하거나 숨긴 값은 패널에서 온 `set`을 SDK가 무시한다. 앱 코드의 `setGlobal`·`setScreenState`는 그대로 되고, **모두 기본값**·바로 진입·되돌리기·재시작도 비활성화된 값까지 함께 바꾼 뒤 `fieldStates`를 다시 계산한다.
- 선언한 값이 아닌 앱 내부 상태로 정한다면 그 상태가 바뀐 뒤 `bench.refresh()`를 부른다.
- 선언하지 않은 화면이나 값을 적거나 콜백이 실패하면 "어댑터 경고"에 나온다. 콜백이 실패하면 모든 값을 활성으로 둔다.

## 구조

```
packages/sdk      어댑터 SDK (프로토콜, 상태 저장소, React 훅)
apps/workbench    워크벤치 (React + TypeScript, Vite)
apps/demo         데모 프로토타입 (카페 주문 앱)
```

워크벤치 디자인은 컴포넌트 탐색기·IDE 같은 데스크톱 개발 도구의 관례를 따른다. Pretendard 13px, 28px 높이의 촘촘한 컨트롤, 중립 회색과 강조색 하나, 그림자 대신 얇은 경계선, Lucide 선 아이콘을 쓰고 OS의 라이트/다크 설정을 따른다. 설정은 속성 표, 히스토리는 이벤트 로그 형태다. 토큰은 `apps/workbench/src/theme.css`에 있다. 데모 프로토타입은 모바일 앱이라 Material 3 토큰(`apps/demo/src/theme.css`)을 그대로 쓴다.

워크벤치는 프로토타입을 iframe에 띄우고 `postMessage`로 통신한다. 메시지 형식은 [packages/sdk/src/protocol.ts](packages/sdk/src/protocol.ts)에 있다.

| 방향 | 메시지 |
|---|---|
| 프로토타입 → 워크벤치 | `hello`(매니페스트+스냅샷), `snapshot`(변경 원인 포함), `action`, `extra`(기록을 남기지 않는 변경), `warning`, `error` |
| 워크벤치 → 프로토타입 | `connect`, `jump`, `set`, `reset-screen`, `restore`, `restart` |

SDK 없이 프로토콜을 직접 구현할 때는 `hello`와 `snapshot`의 스냅샷에 `fieldStates`를 넣으면 값을 비활성화하거나 숨길 수 있다. 생략하면 모든 값이 활성이다.

```json
{
  "screen": "home",
  "global": { "loggedIn": false, "userName": "" },
  "screens": { "home": { "upload": false } },
  "fieldStates": {
    "global": { "userName": { "disabled": "로그인 상태에서만 쓸 수 있어요" } },
    "screens": { "home": { "upload": { "hidden": true } } }
  }
}
```

- 스냅샷마다 전체를 보낸다. 빠진 값은 이전 상태를 유지하는 것이 아니라 활성으로 본다.
- 값은 그대로인데 `fieldStates`만 바뀌었으면 `{ type: 'extra', fieldStates }`를 보낸다. 히스토리에 남지 않는다. 모두 활성으로 돌리려면 `fieldStates: {}`를 보낸다.
- 워크벤치는 비활성화된 값에 `set`을 보내지 않지만, 상태가 막 바뀐 순간에는 엇갈릴 수 있으니 받는 쪽에서도 무시하는 것이 안전하다.
- `restore`로 받은 스냅샷의 `fieldStates`는 그대로 쓰지 말고 되돌린 상태로 다시 계산한다.

## 명령

| 명령 | 내용 |
|---|---|
| `npm run dev` | 워크벤치와 데모를 함께 실행 |
| `npm test` | 단위 테스트 (Vitest) |
| `npm run typecheck` | 전체 타입 검사 |
| `npm run build` | 워크벤치·데모 프로덕션 빌드 |

워크벤치가 처음 열 프로토타입 주소는 `VITE_PROTOTYPE_URL` 환경 변수로 바꿀 수 있다(기본 `http://localhost:5181/`).
