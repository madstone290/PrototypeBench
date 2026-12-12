import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, checkoutFields, type CartState, type CheckoutState } from '../bench';
import { won } from '../data';
import { totals } from '../pricing';
import { Spinner, TopBar } from '../ui';

export function Checkout() {
  const [state, set] = useScreenState<CheckoutState>(bench, 'checkout');
  const [cartScreen] = useScreenState<CartState>(bench, 'cart');
  const [cart] = useGlobal(bench, 'cart');
  const [membership] = useGlobal(bench, 'membership');
  const t = totals(cart, membership, cartScreen.coupon);

  const pay = () => {
    set('error', '');
    set('processing', true);
    window.setTimeout(() => {
      set('processing', false);
      if (bench.getSnapshot().screen !== 'checkout') return;
      if (bench.global('networkError')) {
        set('error', '결제에 실패했어요. 네트워크 상태를 확인해 주세요.');
        return;
      }
      bench.setScreenState('complete', 'orderNumber', 100 + Math.floor(Math.random() * 900));
      bench.setScreenState('complete', 'waitMinutes', 3 + cart.reduce((n, c) => n + c.qty, 0) * 2);
      const profile = bench.screenState<{ orderCount: number; points: number }>('profile');
      bench.setScreenState('profile', 'orderCount', profile.orderCount + 1);
      bench.setScreenState('profile', 'points', profile.points + Math.floor(t.total / 100));
      bench.setGlobal('cart', []);
      bench.go('complete');
    }, 900);
  };

  if (state.processing) {
    return (
      <div className="screen">
        <TopBar title="결제" />
        <Spinner label="결제를 처리하고 있어요…" />
      </div>
    );
  }

  return (
    <div className="screen">
      <TopBar title="결제" back="cart" />
      <div className="content">
        <div className="option">
          <h3>결제 수단</h3>
          <div className="radio-list" role="radiogroup">
            {checkoutFields.payment.options.map((o) => (
              <button key={o.value} role="radio" aria-checked={state.payment === o.value} className="radio" onClick={() => set('payment', o.value)}>
                <span className="radio-dot" aria-hidden />
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <dl className="totals">
          <dt>주문 상품</dt>
          <dd>{cart.reduce((n, c) => n + c.qty, 0)}개</dd>
          <dt className="grand">결제 금액</dt>
          <dd className="grand">{won(t.total)}</dd>
        </dl>
        {state.error && (
          <p className="error" role="alert">
            {state.error}
          </p>
        )}
      </div>
      <footer className="bottom">
        <button className="primary wide" disabled={cart.length === 0} onClick={pay}>
          {cart.length === 0 ? '장바구니가 비어 있어요' : `${won(t.total)} 결제하기`}
        </button>
      </footer>
    </div>
  );
}
