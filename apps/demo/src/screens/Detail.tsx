import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, type DetailState, type MenuState } from '../bench';
import { hasSizes, menuById, unitPrice, won, type Size } from '../data';
import { CartButton, EmptyState, Icon, TopBar } from '../ui';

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
        <EmptyState icon="search_off" title="메뉴를 찾을 수 없어요" />
      </div>
    );
  }

  const soldOut = menu.soldOut.includes(item.id);
  const size = state.size as Size;
  const total = unitPrice(item, size) * state.qty;
  const extra = (s: Size) => unitPrice(item, s) - item.price;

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
        <div className="detail-hero">
          <Icon name={item.icon} />
        </div>
        <h2 className="headline-small detail-name">{item.name}</h2>
        <p className="body-medium supporting">{item.description}</p>
        <p className="title-medium detail-price">{won(item.price)}</p>

        {hasSizes(item) && (
          <section className="option">
            <h3 className="title-small">사이즈</h3>
            <div className="segmented" role="group" aria-label="사이즈">
              {SIZES.map((s) => (
                <button key={s} className="segment label-large" aria-pressed={size === s} onClick={() => set('size', s)}>
                  {size === s && <Icon name="check" />}
                  {s}
                  <span className="segment-sub">{extra(s) === 0 ? '' : extra(s) > 0 ? `+${extra(s)}` : extra(s)}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="option">
          <h3 className="title-small">수량</h3>
          <div className="stepper">
            <button className="icon-btn outlined" aria-label="수량 줄이기" disabled={state.qty <= 1} onClick={() => set('qty', state.qty - 1)}>
              <Icon name="remove" />
            </button>
            <span className="title-medium" aria-live="polite">
              {state.qty}
            </span>
            <button className="icon-btn outlined" aria-label="수량 늘리기" disabled={state.qty >= 10} onClick={() => set('qty', state.qty + 1)}>
              <Icon name="add" />
            </button>
          </div>
        </section>
      </div>
      <footer className="bottom-bar">
        <button className="btn filled wide" disabled={soldOut} onClick={addToCart}>
          {soldOut ? '품절된 메뉴예요' : `${won(total)} 장바구니 담기`}
        </button>
      </footer>
    </div>
  );
}
