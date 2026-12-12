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

- 워크벤치: http://localhost:5173
- 데모 프로토타입(카페 주문 앱): http://localhost:5174

워크벤치는 처음에 데모 프로토타입에 연결된다. 다른 프로토타입은 상단 주소 칸에 URL을 넣고 **연결**을 누른다.

## 기능

### 두 가지 진입 방식
- **진입점부터 탐색**: 가운데 화면에서 버튼을 누르고 이동하며 앱을 실제처럼 사용한다. 좌측 트리의 **▶ 진입점부터 시작**은 모든 값을 기본값으로 되돌리고 진입 화면부터 다시 시작한다.
- **화면 바로 진입**: 트리(또는 흐름도)에서 화면을 누르면 그 화면으로 바로 넘어간다. 그 화면의 값은 기본값으로 돌아가고, 어댑터에 선언한 `enterWith` 전역 값(예: 로그인 상태)이 적용된다.

### 좌측 탐색창 (보기 두 가지 + 검색)
- **검색**: 화면 이름으로 찾는다. Enter를 누르면 첫 결과로 바로 진입한다.
- **그룹별**: 어댑터에 선언한 그룹/폴더 구조 그대로 모든 화면을 한 번씩 보여 준다.
- **이동 흐름**: IDE 파일 탐색기처럼, 외부에서 들어올 수 있는 화면(진입점)을 루트에 두고 각 화면에서 이동할 수 있는 화면을 하위로 펼친다. 같은 화면이 여러 부모 아래 나올 수 있고, 이미 그 경로 위쪽에 있는 화면은 순환(↷)으로 표시하고 더 펼치지 않는다. 앱에서 이동한 현재 화면이 접혀 있으면 가장 짧은 경로를 자동으로 펼친다. 키보드(↑↓ 이동, → 펼치기, ← 접기/부모로, Enter 진입)로도 다룰 수 있다.

### 설정 패널
- **현재 화면**과 **앱 전체** 값을 나눠 보여 준다. 앱 전체 값은 화면을 옮겨도 유지된다.
- 값 종류: 켜고 끄기, 선택, 숫자, 텍스트, JSON(목록·객체).
- **양방향 동기화**
  - 패널 값을 바꾸면 화면이 즉시 다시 그려진다.
  - 화면에서 조작해 값이 바뀌면 패널 값도 따라 바뀐다.
  - 화면이 이동하면 트리 선택과 패널이 현재 화면을 따라간다.
- 값마다 **기본값** 되돌리기, 화면 단위 **초기화**가 있다.

### 워크플로우 확인
- **히스토리**: 이동, 바로 진입, 클릭, 값 변경을 시간순으로 기록한다. 기록마다 출처(앱/패널)를 표시한다. **↩ 이 지점으로**를 누르면 그 기록 직후의 화면과 상태로 돌아간다. 앱 코드가 바꾼 값은 숨길 수 있다.
- **흐름도**: 어댑터에 선언한 화면 간 연결을 진입점부터 위에서 아래로 그린다. 현재 화면, 방문한 화면, 직접 이동한 경로를 강조한다. 노드를 누르면 그 화면으로 바로 진입한다.

### 기타
- 화면 크기: 모바일(390×844), 태블릿, 데스크톱, 채우기. 영역에 맞게 자동으로 축소한다.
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
- 워크벤치 밖에서 열면 SDK는 통신 없이 일반 상태 저장소로만 동작한다.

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
| 프로토타입 → 워크벤치 | `hello`(매니페스트+스냅샷), `snapshot`(변경 원인 포함), `action` |
| 워크벤치 → 프로토타입 | `connect`, `jump`, `set`, `reset-screen`, `restore`, `restart` |

## 명령

| 명령 | 내용 |
|---|---|
| `npm run dev` | 워크벤치와 데모를 함께 실행 |
| `npm test` | 단위 테스트 (Vitest) |
| `npm run typecheck` | 전체 타입 검사 |
| `npm run build` | 워크벤치·데모 프로덕션 빌드 |

워크벤치가 처음 열 프로토타입 주소는 `VITE_PROTOTYPE_URL` 환경 변수로 바꿀 수 있다(기본 `http://localhost:5174/`).
