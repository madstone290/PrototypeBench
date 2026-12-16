/**
 * PrototypeBench adapter for the cafe demo.
 *
 * Declares the screen tree, the values the workbench may change, and wires
 * the SDK to this app's own hash router.
 */
import { createBench, field, flattenScreens, type FieldValues } from '@prototypebench/sdk';
import { CATEGORY_LABEL, MENU, type CartItem } from './data';

export const SAMPLE_CART: CartItem[] = [
  { menuId: 'latte', size: 'M', qty: 2 },
  { menuId: 'cheesecake', size: 'M', qty: 1 },
];

// -- values ------------------------------------------------------------------

const globalFields = {
  loggedIn: field.boolean('로그인 상태', false, { description: '끄면 로그인이 필요한 화면에 안내가 나옵니다.' }),
  userName: field.text('사용자 이름', '김민지'),
  membership: field.select(
    '멤버십',
    [
      { value: 'basic', label: '일반' },
      { value: 'gold', label: '골드' },
      { value: 'vip', label: 'VIP (10% 할인)' },
    ],
    'basic',
  ),
  cart: field.json<CartItem[]>('장바구니', [], {
    description: `[{ "menuId", "size": "S|M|L", "qty" }] 목록. menuId: ${MENU.map((m) => m.id).join(', ')}`,
  }),
  networkError: field.boolean('네트워크 오류', false, { description: '켜면 로그인·메뉴 불러오기·결제가 실패합니다.' }),
  darkMode: field.boolean('다크 모드'),
};

export const loginFields = {
  email: field.text('이메일'),
  loading: field.boolean('로그인 처리 중'),
  error: field.text('오류 메시지'),
};

export const menuFields = {
  category: field.select(
    '카테고리',
    (['all', 'coffee', 'drink', 'dessert'] as const).map((value) => ({ value, label: CATEGORY_LABEL[value] })),
    'all',
  ),
  loading: field.boolean('불러오는 중'),
  showBanner: field.boolean('이벤트 배너', true),
  soldOut: field.json<string[]>('품절 메뉴', [], { description: `품절 처리할 메뉴 ID 목록. 쓸 수 있는 ID: ${MENU.map((m) => m.id).join(', ')}` }),
};

export const detailFields = {
  menuId: field.select(
    '메뉴',
    MENU.map((m) => ({ value: m.id, label: m.name })),
    'americano',
  ),
  size: field.select('사이즈', ['S', 'M', 'L'], 'M'),
  qty: field.number('수량', 1, { min: 1, max: 10 }),
};

export const cartFields = {
  coupon: field.text('쿠폰 코드', '', { description: 'WELCOME 을 넣으면 1,000원 할인' }),
};

export const checkoutFields = {
  payment: field.select(
    '결제 수단',
    [
      { value: 'card', label: '신용카드' },
      { value: 'easy', label: '간편결제' },
      { value: 'store', label: '매장에서 결제' },
    ],
    'card',
  ),
  processing: field.boolean('결제 처리 중'),
  error: field.text('오류 메시지'),
};

export const completeFields = {
  orderNumber: field.number('주문 번호', 128, { min: 1 }),
  waitMinutes: field.number('예상 대기 시간(분)', 7, { min: 0, max: 60 }),
};

export const profileFields = {
  points: field.number('포인트', 1200, { min: 0, step: 100 }),
  orderCount: field.number('주문 횟수', 3, { min: 0 }),
};

export type LoginState = FieldValues<typeof loginFields>;
export type MenuState = FieldValues<typeof menuFields>;
export type DetailState = FieldValues<typeof detailFields>;
export type CartState = FieldValues<typeof cartFields>;
export type CheckoutState = FieldValues<typeof checkoutFields>;
export type CompleteState = FieldValues<typeof completeFields>;
export type ProfileState = FieldValues<typeof profileFields>;

// -- router --------------------------------------------------------------------

export function currentRoute(): string | null {
  const match = window.location.hash.match(/^#\/([\w-]+)/);
  return match ? match[1]! : null;
}

function navigate(screen: string) {
  if (currentRoute() !== screen) window.location.hash = `/${screen}`;
}

// -- adapter ---------------------------------------------------------------------

const loggedIn = { loggedIn: true };

export const bench = createBench({
  app: { name: '카페 주문 데모', description: '로그인 → 메뉴 → 장바구니 → 결제 흐름의 모바일 주문 앱' },
  entry: 'login',
  global: globalFields,
  navigate,
  // Values that do nothing in the current state: say why instead of letting people wonder.
  fieldStates: ({ global, screens }) => {
    const membersOnly = { disabled: !global.loggedIn && '로그인 상태에서만 쓸 수 있어요' };
    const menuList = {
      disabled:
        (global.networkError && '네트워크 오류가 켜져 있어 메뉴 목록이 보이지 않아요') ||
        (screens.menu?.loading === true && '메뉴를 불러오는 중에는 목록이 보이지 않아요'),
    };
    return {
      global: { userName: membersOnly, membership: membersOnly },
      screens: {
        menu: { soldOut: menuList },
        // The payment spinner replaces the whole screen, so there is no place for an error.
        checkout: { error: { hidden: screens.checkout?.processing === true } },
      },
    };
  },
  screens: [
    {
      id: 'start',
      title: '시작',
      children: [{ id: 'login', title: '로그인', description: '이메일로 로그인', state: loginFields, links: ['menu'] }],
    },
    {
      id: 'order',
      title: '주문',
      children: [
        {
          id: 'menu',
          title: '메뉴',
          description: '카테고리별 메뉴 목록',
          state: menuFields,
          links: ['detail', 'cart', 'profile'],
          enterWith: loggedIn,
          entryPoint: '자동 로그인',
        },
        { id: 'detail', title: '메뉴 상세', description: '사이즈·수량 선택', state: detailFields, links: ['cart', 'menu'], enterWith: loggedIn },
        { id: 'cart', title: '장바구니', state: cartFields, links: ['checkout', 'menu'], enterWith: { ...loggedIn, cart: SAMPLE_CART } },
        { id: 'checkout', title: '결제', state: checkoutFields, links: ['complete', 'cart'], enterWith: { ...loggedIn, cart: SAMPLE_CART } },
        { id: 'complete', title: '주문 완료', state: completeFields, links: ['menu'], enterWith: loggedIn, entryPoint: '푸시 알림' },
      ],
    },
    {
      id: 'me',
      title: '내 정보',
      children: [{ id: 'profile', title: '마이페이지', state: profileFields, links: ['menu', 'login'], enterWith: loggedIn }],
    },
  ],
});

/** Connect to the workbench and keep the SDK in step with the hash router. */
export function startAdapter() {
  window.addEventListener('hashchange', () => {
    const route = currentRoute();
    if (route) bench.reportScreen(route);
  });
  bench.start();
  const route = currentRoute();
  if (route && flattenScreens(bench.manifest.tree).some((s) => s.id === route)) bench.reportScreen(route);
  else bench.go(bench.manifest.entry);
}
