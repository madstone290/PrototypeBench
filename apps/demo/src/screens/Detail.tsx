import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, type DetailState, type MenuState } from '../bench';
import { hasSizes, menuById, unitPrice, won, type Size } from '../data';
import { CartButton, TopBar } from '../ui';

const SIZES: Size[] = ['S', 'M', 'L'];

export function Detail() {
  const [state, set] = useScreenState<DetailState>(bench, 'detail');
  const [menu] = useScreenState<MenuState>(bench, 'menu');
  const [cart, setCart] = useGlobal(bench, 'cart');
  const item = menuById(state.menuId);

  if (!item) {
    return (
      <div className="screen">
        <TopBar title="메뉴 상세" back="menu" />
        <div className="state-box">메뉴를 찾을 수 없어요.</div>
      </div>
    );
  }

  const soldOut = menu.soldOut.includes(item.id);
  const size = state.size as Size;
  const total = unitPrice(item, size) * state.qty;

  const addToCart = () => {
    const existing = cart.findIndex((c) => c.menuId === item.id && c.size === size);
    const next =
      existing >= 0
        ? cart.map((c, i) => (i === existing ? { ...c, qty: c.qty + state.qty } : c))
        : [...cart, { menuId: item.id, size, qty: state.qty }];
    setCart(next);
    bench.go('cart');
  };

  return (
    <div className="screen">
      <TopBar title="메뉴 상세" back="menu" right={<CartButton />} />
      <div className="content">
        <div className="detail-hero">{item.emoji}</div>
        <h2 className="detail-name">{item.name}</h2>
        <p className="muted">{item.description}</p>

        {hasSizes(item) && (
          <div className="option">
            <h3>사이즈</h3>
            <div className="segmented">
              {SIZES.map((s) => (
                <button key={s} aria-pressed={size === s} onClick={() => set('size', s)}>
                  {s}
                  <small>{unitPrice(item, s) - item.price >= 0 ? `+${unitPrice(item, s) - item.price}` : unitPrice(item, s) - item.price}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="option">
          <h3>수량</h3>
          <div className="stepper">
            <button aria-label="수량 줄이기" disabled={state.qty <= 1} onClick={() => set('qty', state.qty - 1)}>
              −
            </button>
            <span aria-live="polite">{state.qty}</span>
            <button aria-label="수량 늘리기" disabled={state.qty >= 10} onClick={() => set('qty', state.qty + 1)}>
              +
            </button>
          </div>
        </div>
      </div>
      <footer className="bottom">
        <button className="primary wide" disabled={soldOut} onClick={addToCart}>
          {soldOut ? '품절된 메뉴예요' : `${won(total)} 장바구니 담기`}
        </button>
      </footer>
    </div>
  );
}
