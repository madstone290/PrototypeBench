import type { ReactNode } from 'react';
import { useGlobal } from '@prototypebench/sdk/react';
import { bench } from './bench';

export function Icon({ name, filled = false, className = '' }: { name: string; filled?: boolean; className?: string }) {
  return (
    <span className={`material-symbols-outlined icon ${filled ? 'filled' : ''} ${className}`} aria-hidden>
      {name}
    </span>
  );
}

/** M3 center-aligned top app bar. */
export function TopBar({ title, back, right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <header className="top-app-bar">
      {back ? (
        <button className="icon-btn" aria-label="뒤로" onClick={() => bench.go(back)}>
          <Icon name="arrow_back" />
        </button>
      ) : (
        <span className="icon-space" />
      )}
      <h1 className="title-large">{title}</h1>
      <div className="top-app-bar-actions">{right ?? <span className="icon-space" />}</div>
    </header>
  );
}

export function CartButton() {
  const [cart] = useGlobal(bench, 'cart');
  const count = cart.reduce((n, item) => n + item.qty, 0);
  return (
    <button className="icon-btn" aria-label={`장바구니 ${count}개`} onClick={() => bench.go('cart')}>
      <Icon name="shopping_bag" />
      {count > 0 && <span className="badge label-small">{count}</span>}
    </button>
  );
}

/** M3 indeterminate circular progress indicator. */
export function Progress({ label }: { label: string }) {
  return (
    <div className="progress-wrap" role="status">
      <svg className="progress" viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r="20" />
      </svg>
      <span className="body-medium">{label}</span>
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: string; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} />
      </span>
      <h2 className="title-medium">{title}</h2>
      {body && <p className="body-medium supporting">{body}</p>}
      {action}
    </div>
  );
}

export function LoginRequired() {
  return (
    <div className="screen">
      <EmptyState
        icon="lock"
        title="로그인이 필요해요"
        body="주문하려면 먼저 로그인해 주세요."
        action={
          <button className="btn filled" onClick={() => bench.go('login')}>
            로그인하러 가기
          </button>
        }
      />
    </div>
  );
}

/** M3 outlined text field with a raised label. */
export function TextField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  error,
  supporting,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  error?: boolean;
  supporting?: string;
}) {
  const id = `tf-${label}`;
  return (
    <div className="text-field">
      <div className={`outlined ${error ? 'error' : ''}`}>
        <label htmlFor={id} className="outlined-label body-small">
          {label}
        </label>
        <input id={id} className="body-large" type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      </div>
      {supporting && <p className={`body-small field-supporting ${error ? 'error-text' : ''}`}>{supporting}</p>}
    </div>
  );
}
