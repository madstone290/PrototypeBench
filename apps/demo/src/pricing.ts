import { menuById, unitPrice, type CartItem } from './data';

export const COUPON_CODE = 'WELCOME';
export const COUPON_AMOUNT = 1000;

export interface Totals {
  subtotal: number;
  membershipDiscount: number;
  couponDiscount: number;
  total: number;
}

export function totals(cart: CartItem[], membership: string, coupon: string): Totals {
  const subtotal = cart.reduce((sum, c) => {
    const item = menuById(c.menuId);
    return item ? sum + unitPrice(item, c.size) * c.qty : sum;
  }, 0);
  const membershipDiscount = membership === 'vip' ? Math.round((subtotal * 0.1) / 10) * 10 : 0;
  const couponDiscount = coupon.trim().toUpperCase() === COUPON_CODE && subtotal > 0 ? COUPON_AMOUNT : 0;
  return { subtotal, membershipDiscount, couponDiscount, total: Math.max(0, subtotal - membershipDiscount - couponDiscount) };
}
