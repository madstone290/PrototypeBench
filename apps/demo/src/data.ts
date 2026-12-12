export type Category = 'coffee' | 'drink' | 'dessert';
export type Size = 'S' | 'M' | 'L';

export interface MenuItem {
  id: string;
  name: string;
  category: Category;
  price: number;
  /** Material Symbols name. */
  icon: string;
  description: string;
}

export interface CartItem {
  menuId: string;
  size: Size;
  qty: number;
}

export const MENU: MenuItem[] = [
  { id: 'americano', name: '아메리카노', category: 'coffee', price: 4500, icon: 'coffee', description: '깔끔하고 진한 에스프레소에 물을 더했어요.' },
  { id: 'latte', name: '카페 라테', category: 'coffee', price: 5000, icon: 'local_cafe', description: '에스프레소와 부드러운 우유의 조화.' },
  { id: 'vanilla', name: '바닐라 라테', category: 'coffee', price: 5500, icon: 'icecream', description: '바닐라 시럽으로 달콤함을 더한 라테.' },
  { id: 'coldbrew', name: '콜드브루', category: 'coffee', price: 5000, icon: 'coffee_maker', description: '찬물로 12시간 우려낸 부드러운 커피.' },
  { id: 'lemonade', name: '레몬에이드', category: 'drink', price: 5500, icon: 'local_drink', description: '상큼한 레몬과 탄산수.' },
  { id: 'greentea', name: '녹차 라테', category: 'drink', price: 5500, icon: 'emoji_food_beverage', description: '진한 말차와 우유.' },
  { id: 'cheesecake', name: '치즈케이크', category: 'dessert', price: 6500, icon: 'cake', description: '꾸덕한 뉴욕 스타일 치즈케이크.' },
  { id: 'cookie', name: '초코 쿠키', category: 'dessert', price: 3000, icon: 'cookie', description: '초코칩이 듬뿍 들어간 쿠키.' },
];

export const CATEGORY_LABEL: Record<Category | 'all', string> = {
  all: '전체',
  coffee: '커피',
  drink: '음료',
  dessert: '디저트',
};

export const SIZE_EXTRA: Record<Size, number> = { S: -500, M: 0, L: 700 };

export function menuById(id: string): MenuItem | undefined {
  return MENU.find((m) => m.id === id);
}

/** Desserts come in one size. */
export function hasSizes(item: MenuItem): boolean {
  return item.category !== 'dessert';
}

export function unitPrice(item: MenuItem, size: Size): number {
  return item.price + (hasSizes(item) ? SIZE_EXTRA[size] : 0);
}

export const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;
