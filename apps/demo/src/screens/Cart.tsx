import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, type CartState } from '../bench';
import { menuById, unitPrice, won } from '../data';
import { totals } from '../pricing';
import { TopBar } from '../ui';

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
        <div className="content state-box">
          <div className="big-emoji">🛒</div>
          <p>장바구니가 비어 있어요.</p>
          <button onClick={() => bench.go('menu')}>메뉴 보러 가기</button>
        </div>
      ) : (
        <>
          <div className="content">
            <ul className="cart-list">
              {cart.map((c, i) => {
                const item = menuById(c.menuId);
                if (!item) return null;
                return (
                  <li key={`${c.menuId}-${c.size}`} className="cart-item">
                    <span className="menu-emoji">{item.emoji}</span>
                    <span className="menu-info">
                      <span className="menu-name">{item.name}</span>
                      <span className="menu-desc">
                        {item.category !== 'dessert' ? `${c.size} · ` : ''}
                        {won(unitPrice(item, c.size) * c.qty)}
                      </span>
                    </span>
                    <span className="stepper small">
                      <button aria-label={`${item.name} 하나 빼기`} onClick={() => changeQty(i, -1)}>
                        −
                      </button>
                      <span>{c.qty}</span>
                      <button aria-label={`${item.name} 하나 더`} onClick={() => changeQty(i, 1)}>
                        +
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
            <label className="coupon">
              쿠폰 코드
              <input value={state.coupon} placeholder="WELCOME" onChange={(e) => set('coupon', e.target.value)} />
            </label>
            <dl className="totals">
              <dt>상품 금액</dt>
              <dd>{won(t.subtotal)}</dd>
              {t.membershipDiscount > 0 && (
                <>
                  <dt>VIP 할인</dt>
                  <dd className="discount">−{won(t.membershipDiscount)}</dd>
                </>
              )}
              {t.couponDiscount > 0 && (
                <>
                  <dt>쿠폰 할인</dt>
                  <dd className="discount">−{won(t.couponDiscount)}</dd>
                </>
              )}
              <dt className="grand">결제 금액</dt>
              <dd className="grand">{won(t.total)}</dd>
            </dl>
          </div>
          <footer className="bottom">
            <button className="primary wide" onClick={() => bench.go('checkout')}>
              {won(t.total)} 주문하기
            </button>
          </footer>
        </>
      )}
    </div>
  );
}
