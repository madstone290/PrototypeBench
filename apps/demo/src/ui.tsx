import type { ReactNode } from 'react';
import { useGlobal } from '@prototypebench/sdk/react';
import { bench } from './bench';

export function TopBar({ title, back, right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <header className="topbar">
      {back ? (
        <button className="icon" aria-label="뒤로" onClick={() => bench.go(back)}>
          ←
        </button>
      ) : (
        <span className="icon-space" />
      )}
      <h1>{title}</h1>
      <div className="topbar-right">{right ?? <span className="icon-space" />}</div>
    </header>
  );
}

export function CartButton() {
  const [cart] = useGlobal(bench, 'cart');
  const count = cart.reduce((n, item) => n + item.qty, 0);
  return (
    <button className="icon cart-btn" aria-label={`장바구니 ${count}개`} onClick={() => bench.go('cart')}>
      🛒{count > 0 && <span className="count">{count}</span>}
    </button>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" aria-hidden />
      {label}
    </div>
  );
}

export function LoginRequired() {
  return (
    <div className="screen center-screen">
      <div className="big-emoji">🔒</div>
      <h2>로그인이 필요해요</h2>
      <p className="muted">주문하려면 먼저 로그인해 주세요.</p>
      <button className="primary wide" onClick={() => bench.go('login')}>
        로그인하러 가기
      </button>
    </div>
  );
}
