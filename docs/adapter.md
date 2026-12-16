# 어댑터 작성

어댑터는 프로토타입의 화면과 조절할 값을 선언하고, 앱의 상태를 워크벤치와 맞추는 코드입니다. 설치와 가장 작은 예시는 [README](../README.md#내-프로토타입-연결하기)에 있고, 실제 앱 규모의 예시는 [apps/demo/src/bench.ts](../apps/demo/src/bench.ts)에 있습니다.

- [화면 선언](#화면-선언)
- [값 선언](#값-선언)
- [라우터와 연결하기](#라우터와-연결하기)
- [값 읽고 쓰기](#값-읽고-쓰기)
- [프리셋](#프리셋)
- [값 잠그기와 숨기기](#값-잠그기와-숨기기)
- [선언하지 않은 상태까지 되돌리기](#선언하지-않은-상태까지-되돌리기)
- [클릭과 행동 기록](#클릭과-행동-기록)
- [조종할 수 있는 곳 제한하기](#조종할-수-있는-곳-제한하기)
- [설정 전체](#설정-전체)

## 화면 선언

```ts
createBench({
  app: { name: '카페 주문', description: '모바일 주문 앱' },
  entry: 'login',
  screens: [
    { id: 'login', title: '로그인', links: ['menu'] },
    {
      id: 'order', title: '주문', children: [       // children이 있으면 그룹
        {
          id: 'menu', title: '메뉴', description: '카테고리별 메뉴 목록',
          links: ['cart'],
          enterWith: { loggedIn: true },
          entryPoint: '푸시 알림',
        },
        { id: 'cart', title: '장바구니', links: ['menu'], enterWith: { loggedIn: true } },
      ],
    },
  ],
  global: { loggedIn: field.boolean('로그인 상태') },
});
```

| 항목 | 내용 |
|---|---|
| `id`, `title` | 고유한 이름과 화면 목록에 보일 이름 |
| `description` | 설정 패널에 보일 설명 |
| `state` | 이 화면의 값 |
| `presets` | 자주 보는 값 조합. [프리셋](#프리셋) 참고 |
| `links` | 이동할 수 있는 화면. 흐름도와 경로별 보기에 쓰입니다. |
| `enterWith` | 워크벤치에서 바로 들어올 때 함께 맞출 전역 값 |
| `entryPoint` | 앱 밖에서 들어올 수 있는 화면 표시. `true` 또는 `'딥링크'` 같은 짧은 설명. `entry` 화면은 적지 않아도 됩니다. |

## 값 선언

`global`은 앱 전체 값, 화면의 `state`는 그 화면의 값입니다.

| 종류 | 예 |
|---|---|
| 켜고 끄기 | `field.boolean('불러오는 중', false)` |
| 선택 | `field.select('크기', ['S', 'M', 'L'], 'M')` |
| 숫자 | `field.number('수량', 1, { min: 1, max: 10, step: 1 })` |
| 텍스트 | `field.text('이름', '김민지', { multiline: false })` |
| 목록·객체 | `field.json<string[]>('품절 메뉴', [])` |

- 모든 종류에 `{ description }`을 줄 수 있습니다.
- 선택 값에 보일 이름을 따로 주려면 `{ value: 'vip', label: 'VIP' }`를 씁니다.
- 선택 값 중 빈 값과 `@`로 시작하는 값은 상태 표시용으로 보고 검색에서 뺍니다.

## 라우터와 연결하기

`navigate`를 생략하면 SDK가 현재 화면을 `entry`부터 관리하고, 앱은 `bench.getSnapshot().screen`이나 `useCurrentScreen`으로 그립니다.

앱에 라우터가 있으면 양쪽을 이어 줍니다.

```ts
export const bench = createBench({
  // …
  navigate: (screen) => router.push(`/${screen}`),        // 워크벤치 → 앱
});

bench.start();
bench.reportScreen(screenOf(router.current));             // 처음 화면
router.onChange((route) => bench.reportScreen(screenOf(route)));  // 앱 → 워크벤치
```

`router`와 `screenOf`(주소를 화면 `id`로 바꾸는 함수)는 앱에 맞게 바꿉니다. 이때는 `reportScreen`이나 `go`를 부르기 전까지 현재 화면이 `null`입니다.

## 값 읽고 쓰기

```ts
bench.global('loggedIn');                    // 읽기
bench.screenState('menu').loading;
bench.setGlobal('loggedIn', true);           // 하나 바꾸기
bench.setScreenState('menu', 'loading', true);

bench.setScreenStates('menu', { loading: false, category: 'coffee' });  // 여러 개를 한 번에
bench.go('cart', { state: { coupon: 'WELCOME' }, global: { loggedIn: true } });  // 이동하면서

bench.subscribe((cause) => { /* 바뀔 때마다. cause.via가 'workbench'면 패널에서 바꾼 값 */ });
```

`setScreenStates`와 `go`의 옵션은 여러 변경을 히스토리 기록 하나로 남깁니다. 기록에는 처음 달라진 값 하나가 적히고, 되돌리면 모두 함께 돌아갑니다. 이미 그 화면이면 `go`는 값만 바꾸고 `navigate`를 부르지 않습니다.

### React 훅

```tsx
import { useBenchSnapshot, useCurrentScreen, useGlobal, useScreenState } from '@prototypebench/sdk/react';

const screen = useCurrentScreen(bench);
const [loggedIn, setLoggedIn] = useGlobal(bench, 'loggedIn');
const [state, set, { patch, applyPreset }] = useScreenState<MenuState>(bench, 'menu');

set('loading', true);
patch({ loading: false, category: 'coffee' });
applyPreset('sold-out');
```

화면 값의 타입은 선언에서 뽑을 수 있습니다.

```ts
import type { FieldValues } from '@prototypebench/sdk';

export const menuFields = { loading: field.boolean('불러오는 중') };
export type MenuState = FieldValues<typeof menuFields>;
```

## 프리셋

자주 보는 값 조합에 이름을 붙입니다. 선언하면 설정 맨 앞에 **프리셋** 선택이 생깁니다.

```ts
{
  id: 'cart', title: '장바구니',
  state: {
    list: field.select('담은 메뉴', ['filled', 'empty'], 'filled'),
    coupon: field.text('쿠폰 코드'),
  },
  presets: [
    { id: 'basic', label: '기본' },
    { id: 'empty', label: '빈 장바구니', state: { list: 'empty' } },
    { id: 'guest', label: '비회원', state: { list: 'empty' }, global: { loggedIn: false } },
  ],
}
```

- 프리셋을 고르면 `state`에 적은 값을 넣고 나머지 화면 값은 선언한 기본값으로 돌립니다. `global`이 있으면 함께 바꿉니다. 코드에서는 `bench.applyPreset('cart', 'empty')`를 씁니다.
- 값을 하나씩 바꾸면 맞는 프리셋으로 선택이 따라가고, 맞는 것이 없으면 **직접 조합**(`'@custom'`)이 됩니다. 화면 값이 같은 프리셋이 여럿이면 지금 고른 것, `global`까지 맞는 것, 먼저 적은 것 순으로 정합니다.
- **첫 프리셋이 그 화면의 처음 상태입니다.** 바로 들어갈 때는 첫 프리셋의 `global`도 적용하며 `enterWith`보다 우선합니다. **모두 기본값**은 화면 값만 되돌립니다.
- 현재 프리셋은 `bench.screenState('cart').preset`에 있습니다. 그래서 `preset`이라는 이름의 값은 따로 선언할 수 없습니다.
- 중복된 `id`나 선언하지 않은 값을 쓰면 시작할 때 오류가 납니다.

## 값 잠그기와 숨기기

지금 상태에서 의미 없는 값을 패널에서 잠그거나 숨깁니다. `fieldStates`는 현재 상태를 받아 **평소와 다른 값만** 돌려줍니다.

```ts
createBench({
  // …
  fieldStates: (s) => ({
    global: { userName: { disabled: !s.global.loggedIn && '로그인 상태에서만 쓸 수 있어요' } },
    screens: { checkout: { error: { hidden: s.screens.checkout?.processing === true } } },
  }),
});
```

- `disabled`에는 이유를 적는 것을 권합니다. 패널에 그대로 보입니다. `true`는 이유 없이 잠그고, `false`와 빈 문자열은 잠그지 않습니다.
- `hidden: true`는 패널에서 뺍니다. 왜 없는지 알 수 없으므로 꼭 필요할 때만 씁니다.
- 잠긴 값은 **패널에서만** 바꿀 수 없습니다. 앱 코드, 바로 진입, 되돌리기, 재시작은 그대로 값을 바꿉니다.
- 상태가 바뀔 때마다, 그리고 창 크기가 바뀔 때 다시 계산합니다. 창 크기 변경에 반응하지 않으려면 `refreshOnResize: false`를 씁니다.
- 선언하지 않은 앱 내부 상태로 정한다면 그 상태가 바뀐 뒤 `bench.refresh()`를 부릅니다.
- 함수가 실패하거나 선언하지 않은 값을 적으면 어댑터 경고에 나옵니다.

## 선언하지 않은 상태까지 되돌리기

히스토리는 선언한 값과 화면을 되돌립니다. 열린 시트나 입력 중인 글자처럼 선언하지 않은 상태까지 되돌리려면 `persist`를 씁니다.

```ts
createBench({
  // …
  persist: {
    save: () => structuredClone(store.state),        // 함수가 없는 데이터여야 합니다
    load: (data, snapshot) => store.replace(data),   // navigate 대신 불리므로 화면 이동도 여기서 합니다
  },
});
```

선언한 값은 그대로인데 저장할 상태만 바뀌었다면, 화면을 다시 그린 뒤 `bench.refresh()`를 불러 마지막 기록에 반영합니다. 워크벤치 페이지를 새로 고치면 `persist` 상태는 기록에서 빠집니다.

## 클릭과 행동 기록

버튼과 링크 클릭은 자동으로 기록합니다. 이름은 `data-bench-action`, `aria-label`, 버튼 글자 순으로 정합니다. 끄려면 `captureClicks: false`를 씁니다.

클릭이 아닌 행동은 직접 남깁니다.

```ts
bench.action('결제 시도');
bench.warn('메뉴 데이터가 비어 있어요');   // 어댑터 경고에 표시
```

## 조종할 수 있는 곳 제한하기

SDK는 프로토타입을 iframe으로 띄운 페이지의 명령만 받습니다. 하지만 기본으로는 어느 페이지가 띄웠는지 가리지 않으므로, 공개된 곳에 배포하는 프로토타입에는 허용할 주소를 정해 두세요.

```ts
createBench({
  // …
  allowedOrigins: ['http://localhost:5180', 'null'],
});
```

파일로 연 `PrototypeBench.html`의 출처는 문자열 `'null'`입니다. 다른 로컬 파일이나 샌드박스된 페이지도 같은 출처를 쓰므로 공개 배포판에는 넣지 않는 것이 좋습니다. 배포판에서 연결이 필요 없다면 `bench.start()`를 부르지 않으면 됩니다.

워크벤치 밖에서 열면 SDK는 통신 없이 평범한 상태 저장소로 동작합니다.

## 설정 전체

| 항목 | 필수 | 내용 |
|---|---|---|
| `app` | ✓ | `{ name, description? }` |
| `entry` | ✓ | 처음 화면의 `id` |
| `screens` | ✓ | [화면 선언](#화면-선언) |
| `global` | | [앱 전체 값](#값-선언) |
| `navigate` | | [라우터와 연결하기](#라우터와-연결하기) |
| `fieldStates`, `refreshOnResize` | | [값 잠그기와 숨기기](#값-잠그기와-숨기기) |
| `persist` | | [선언하지 않은 상태까지 되돌리기](#선언하지-않은-상태까지-되돌리기) |
| `captureClicks` | | [클릭과 행동 기록](#클릭과-행동-기록). 기본 `true` |
| `allowedOrigins` | | [조종할 수 있는 곳 제한하기](#조종할-수-있는-곳-제한하기) |
| `warnings` | | 어댑터 경고에 보일 문장 목록 |
