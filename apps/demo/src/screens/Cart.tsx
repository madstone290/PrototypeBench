import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, type CartState } from '../bench';
import { menuById, unitPrice, won } from '../data';
import { totals } from '../pricing';
import { EmptyState, Icon, TextField, TopBar } from '../ui';

export function Cart() {
  const [state, set] = useScreenState<CartState>(bench, 'cart');
  const [cart, setCart] = useGlobal(bench, 'cart');
  const [membership] = useGlobal(bench, 'membership');
  const t = totals(cart, membership, state.coupon);

  const changeQty = (index: number, delta: number) =>
    setCart(cart.map((c, i) => (i === index ? { ...c, qty: c.qty + delta } : c)).filter((c) => c.qty > 0));

  return (
    <div className="screen">
      <TopBar title="장바구니" back="menu" />
      {cart.length === 0 ? (
        <EmptyState
          icon="shopping_bag"
          title="장바구니가 비어 있어요"
          action={
            <button className="btn tonal" onClick={() => bench.go('menu')}>
              메뉴 보러 가기
            </button>
          }
        />
      ) : (
        <>
          <div className="content">
            <ul className="list">
              {cart.map((c, i) => {
                const item = menuById(c.menuId);
                if (!item) return null;
                return (
                  <li key={`${c.menuId}-${c.size}`} className="list-item static">
                    <span className="leading-icon">
                      <Icon name={item.icon} />
                    </span>
                    <span className="list-text">
                      <span className="body-large">{item.name}</span>
                      <span className="body-medium supporting">
                        {item.category !== 'dessert' ? `${c.size} · ` : ''}
                        {won(unitPrice(item, c.size) * c.qty)}
                      </span>
                    </span>
                    <span className="stepper compact">
                      <button className="icon-btn small" aria-label={`${item.name} 하나 빼기`} onClick={() => changeQty(i, -1)}>
                        <Icon name={c.qty === 1 ? 'delete' : 'remove'} />
                      </button>
                      <span className="label-large">{c.qty}</span>
                      <button className="icon-btn small" aria-label={`${item.name} 하나 더`} onClick={() => changeQty(i, 1)}>
                        <Icon name="add" />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="spaced">
              <TextField label="쿠폰 코드" value={state.coupon} placeholder="WELCOME" onChange={(v) => set('coupon', v)} supporting={t.couponDiscount > 0 ? '쿠폰이 적용됐어요' : undefined} />
            </div>
            <dl className="card outlined-card totals">
              <dt className="body-medium">상품 금액</dt>
              <dd className="body-medium">{won(t.subtotal)}</dd>
              {t.membershipDiscount > 0 && (
                <>
                  <dt className="body-medium">VIP 할인</dt>
                  <dd className="body-medium discount">−{won(t.membershipDiscount)}</dd>
                </>
              )}
              {t.couponDiscount > 0 && (
                <>
                  <dt className="body-medium">쿠폰 할인</dt>
                  <dd className="body-medium discount">−{won(t.couponDiscount)}</dd>
                </>
              )}
              <dt className="title-medium grand">결제 금액</dt>
              <dd className="title-medium grand">{won(t.total)}</dd>
            </dl>
          </div>
          <footer className="bottom-bar">
            <button className="btn filled wide" onClick={() => bench.go('checkout')}>
              {won(t.total)} 주문하기
            </button>
          </footer>
        </>
      )}
    </div>
  );
}
