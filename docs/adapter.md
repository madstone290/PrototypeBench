# 어댑터

프로토타입 안에서 화면과 값을 선언하는 코드를 어댑터라고 부릅니다. 설치 방법은 [README](../README.md#프로토타입-연결하기)를 참고하세요.

## 옵션

```ts
const bench = createBench({ /* 옵션 */ });
bench.start();
```

| 이름 | 설명 |
|---|---|
| `app` | `{ name, description? }` |
| `entry` | 첫 화면의 `id` |
| `screens` | [화면 목록](#screens) |
| `global` | 앱 전체에서 쓰는 [값](#값) |
| `navigate` | [라우터 연동](#라우터-연동) |
| `fieldStates` | [값 잠금과 숨김](#fieldstates) |
| `refreshOnResize` | 창 크기가 바뀔 때 `fieldStates`를 다시 계산할지 여부. 기본값 `true` |
| `persist` | [선언하지 않은 상태 저장](#persist) |
| `captureClicks` | 버튼과 링크 클릭을 히스토리에 남길지 여부. 기본값 `true` |
| `allowedOrigins` | [연결을 허용할 주소](#allowedorigins) |
| `warnings` | 워크벤치의 어댑터 경고에 표시할 문장 목록 |

`app`, `entry`, `screens`는 필수입니다.

## screens

```ts
screens: [
  { id: 'login', title: '로그인', links: ['menu'] },
  {
    id: 'order',
    title: '주문',
    children: [
      { id: 'menu', title: '메뉴', links: ['cart'], enterWith: { loggedIn: true }, entryPoint: '푸시 알림' },
      { id: 'cart', title: '장바구니', links: ['menu'], enterWith: { loggedIn: true } },
    ],
  },
]
```

`children`이 있으면 그룹이 됩니다.

| 이름 | 설명 |
|---|---|
| `id` | 화면 ID. 중복되면 안 됩니다. |
| `title` | 화면 이름 |
| `description` | 설정 패널에 표시할 설명 |
| `state` | 화면에서 쓰는 [값](#값) |
| `presets` | [프리셋](#presets) |
| `links` | 이 화면에서 이동할 수 있는 화면 ID |
| `enterWith` | 화면 트리에서 바로 들어올 때 적용할 전역 값 |
| `entryPoint` | 딥링크처럼 앱 밖에서 들어올 수 있는 화면. `true`나 짧은 설명을 넣습니다. |

## 값

```ts
field.boolean('불러오는 중', false)
field.select('크기', ['S', 'M', 'L'], 'M')
field.select('등급', [{ value: 'vip', label: 'VIP' }, { value: 'basic', label: '일반' }], 'basic')
field.number('수량', 1, { min: 1, max: 10, step: 1 })
field.text('이름', '김민지', { multiline: false })
field.json<string[]>('품절 메뉴', [])
```

마지막 인자에 `description`을 넣으면 설정 패널에 같이 표시됩니다.

`field.select`에서 값이 비어 있거나 `@`로 시작하는 항목은 검색 결과에 나오지 않습니다.

## 값 읽기와 쓰기

```ts
bench.global('loggedIn');
bench.setGlobal('loggedIn', true);

bench.screenState('menu').loading;
bench.setScreenState('menu', 'loading', true);

bench.go('cart');
bench.subscribe((cause) => render());
```

`cause.via`가 `'workbench'`면 워크벤치에서 바꾼 값입니다.

여러 값을 한 번에 바꾸려면 아래 함수를 씁니다. 히스토리에는 한 건으로 남습니다.

```ts
bench.setScreenStates('menu', { loading: false, category: 'coffee' });
bench.go('cart', { state: { coupon: 'WELCOME' }, global: { loggedIn: true } });
```

### React

```tsx
import { useBenchSnapshot, useCurrentScreen, useGlobal, useScreenState } from '@prototypebench/sdk/react';

const screen = useCurrentScreen(bench);
const [loggedIn, setLoggedIn] = useGlobal(bench, 'loggedIn');
const [state, set, { patch, applyPreset }] = useScreenState<MenuState>(bench, 'menu');

set('loading', true);
patch({ loading: false, category: 'coffee' });
```

화면 값 타입은 `FieldValues`로 만들 수 있습니다.

```ts
import { field, type FieldValues } from '@prototypebench/sdk';

const menuFields = { loading: field.boolean('불러오는 중') };
type MenuState = FieldValues<typeof menuFields>;
```

## 라우터 연동

`navigate`가 없으면 SDK가 현재 화면을 관리합니다. 앱에 라우터가 있으면 다음과 같이 연결합니다.

```ts
const bench = createBench({
  // ...
  navigate: (screen) => router.push(`/${screen}`),
});

bench.start();
bench.reportScreen(currentScreen());
router.onChange(() => bench.reportScreen(currentScreen()));
```

`navigate`는 워크벤치에서 화면을 옮길 때 호출됩니다. 앱에서 화면이 바뀌면 `reportScreen`으로 알려 주세요. `router`와 `currentScreen`은 사용하는 라우터에 맞게 바꾸면 됩니다.

`navigate`를 쓰면 `reportScreen`이나 `go`를 호출하기 전까지 현재 화면이 `null`입니다.

## presets

```ts
{
  id: 'cart',
  title: '장바구니',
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

설정 맨 위에 프리셋 선택이 생깁니다. `state`에 없는 값은 기본값으로 초기화됩니다. 코드에서는 `bench.applyPreset('cart', 'empty')`로 적용합니다.

값을 직접 바꿔서 프리셋과 달라지면 "직접 조합"(`@custom`)으로 표시됩니다. 값이 다시 프리셋과 같아지면 그 프리셋으로 돌아갑니다.

첫 번째 프리셋이 화면의 초기 상태가 됩니다. 화면 트리에서 들어올 때는 첫 번째 프리셋의 `global`도 적용되고, `enterWith`와 겹치면 프리셋이 우선합니다.

현재 프리셋은 `bench.screenState('cart').preset`으로 확인합니다. 이 이름을 쓰기 때문에 프리셋이 있는 화면의 `state`에는 `preset`을 넣을 수 없습니다.

## fieldStates

현재 상태에서 쓸 수 없는 값을 잠그거나 숨깁니다. 바뀌는 항목만 반환하면 됩니다.

```ts
fieldStates: (s) => ({
  global: { userName: { disabled: !s.global.loggedIn && '로그인 상태에서만 쓸 수 있습니다' } },
  screens: { checkout: { error: { hidden: s.screens.checkout?.processing === true } } },
})
```

`disabled`에 문자열을 넣으면 설정 패널에 이유로 표시됩니다.

워크벤치에서만 막히고, 앱 코드에서는 그대로 바꿀 수 있습니다.

상태가 바뀔 때마다 자동으로 다시 계산합니다. 선언하지 않은 값을 기준으로 쓴다면 그 값이 바뀐 뒤에 `bench.refresh()`를 호출하세요.

## persist

히스토리에서 되돌릴 때는 선언한 값만 복원됩니다. 열려 있는 모달이나 입력 중인 내용까지 복원하려면 `persist`를 씁니다.

```ts
persist: {
  save: () => structuredClone(store.state),
  load: (data, snapshot) => store.replace(data),
}
```

`save`는 함수가 들어 있지 않은 데이터를 반환해야 합니다. 되돌릴 때는 `navigate` 대신 `load`가 호출되므로 화면 이동도 `load`에서 처리해야 합니다.

저장할 상태만 바뀌었을 때는 화면을 다시 그린 뒤 `bench.refresh()`를 호출하세요. 워크벤치를 새로고침하면 `persist`로 저장한 상태는 사라집니다.

## 클릭 기록

버튼과 링크를 누르면 자동으로 기록됩니다. 이름은 `data-bench-action`, `aria-label`, 버튼 텍스트 순으로 정해집니다.

```ts
bench.action('결제 시도');             // 직접 기록
bench.warn('메뉴 데이터가 비어 있음');   // 어댑터 경고에 표시
```

## allowedOrigins

```ts
allowedOrigins: ['https://bench.example.com']
```

지정한 주소에서 띄운 워크벤치만 연결할 수 있습니다. 지정하지 않으면 iframe으로 띄운 페이지를 구분하지 않으므로, 프로토타입을 외부에 배포한다면 꼭 지정하세요.

파일로 연 `PrototypeBench.html`을 허용하려면 문자열 `'null'`을 넣습니다. 다른 로컬 파일에서도 연결할 수 있게 되므로 배포용에는 넣지 않는 편이 좋습니다.

워크벤치 없이 열면 연결 없이 그대로 동작합니다.
