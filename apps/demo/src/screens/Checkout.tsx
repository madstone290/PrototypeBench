import { useGlobal, useScreenState } from '@prototypebench/sdk/react';
import { bench, checkoutFields, type CartState, type CheckoutState } from '../bench';
import { won } from '../data';
import { totals } from '../pricing';
import { Icon, Progress, TopBar } from '../ui';

const PAYMENT_ICON: Record<string, string> = { card: 'credit_card', easy: 'account_balance_wallet', store: 'storefront' };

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
        <Progress label="결제를 처리하고 있어요…" />
      </div>
    );
  }

  return (
    <div className="screen">
      <TopBar title="결제" back="cart" />
      <div className="content">
        <section className="option">
          <h3 className="title-small">결제 수단</h3>
          <div className="list" role="radiogroup" aria-label="결제 수단">
            {checkoutFields.payment.options.map((o) => (
              <button key={o.value} role="radio" aria-checked={state.payment === o.value} className="list-item radio-item" onClick={() => set('payment', o.value)}>
                <span className="radio" aria-hidden />
                <span className="list-text body-large">{o.label}</span>
                <Icon name={PAYMENT_ICON[o.value] ?? 'payments'} className="supporting" />
              </button>
            ))}
          </div>
        </section>
        <dl className="card outlined-card totals">
          <dt className="body-medium">주문 상품</dt>
          <dd className="body-medium">{cart.reduce((n, c) => n + c.qty, 0)}개</dd>
          <dt className="title-medium grand">결제 금액</dt>
          <dd className="title-medium grand">{won(t.total)}</dd>
        </dl>
        {state.error && (
          <div className="card error-card body-medium" role="alert">
            <Icon name="error" />
            {state.error}
          </div>
        )}
      </div>
      <footer className="bottom-bar">
        <button className="btn filled wide" disabled={cart.length === 0} onClick={pay}>
          {cart.length === 0 ? '장바구니가 비어 있어요' : `${won(t.total)} 결제하기`}
        </button>
      </footer>
    </div>
  );
}
