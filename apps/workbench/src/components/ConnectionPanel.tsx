import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shortAddress, type RecentPrototype } from '../recent';
import { FOCUS_SETTLE_MS } from '../focusGuard';
import type { Status } from '../session';
import { Icon } from './Icon';

const STATUS_LABEL: Record<Status, string> = { loading: '연결 중', connected: '연결됨', timeout: '응답 없음', error: '어댑터 오류' };

interface Props {
  url: string;
  status: Status;
  app?: { name: string; description?: string };
  recent: RecentPrototype[];
  onConnect: (url: string) => void;
  onReload: () => void;
}

/**
 * Which prototype is open, with its address tucked away: the name row opens
 * a panel over the screen list with the address field and the recent list.
 * Opens by itself when connecting fails, closes once connected.
 */
export function ConnectionPanel({ url, status, app, recent, onConnect, onReload }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(url);
  const rootRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Only a person opening it moves the focus, not a failed connection.
  const focusOnOpen = useRef(false);
  // Opened by a person who has not asked to connect yet: a page that finishes
  // loading meanwhile must not close it under their hands.
  const inUse = useRef(false);

  useEffect(() => {
    if (status === 'timeout' || status === 'error') setOpen(true);
    if (status === 'connected' && !inUse.current) setOpen(false);
  }, [status]);
  useEffect(() => setDraft(url), [url, open]);
  useEffect(() => {
    if (!open) inUse.current = false;
  }, [open]);
  useLayoutEffect(() => {
    if (open && focusOnOpen.current) inputRef.current?.select();
    focusOnOpen.current = false;
  }, [open]);

  // A press anywhere else closes it. Presses inside the prototype do not reach
  // this page; the focus moving into its iframe tells. (Switching to another
  // window also blurs, and must not close it: the person may be copying an address.)
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // Looked at a moment later: the focus guard may have taken the focus back.
    let timer = 0;
    const onBlur = () => {
      timer = window.setTimeout(() => {
        if (document.activeElement instanceof HTMLIFrameElement) setOpen(false);
      }, FOCUS_SETTLE_MS);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('blur', onBlur);
      window.clearTimeout(timer);
    };
  }, [open]);

  const next = draft.trim();
  const edited = next !== '' && next !== url;
  const name = app?.name ?? recent.find((r) => r.url === url)?.name ?? '프로토타입 없음';

  const toggle = () => {
    focusOnOpen.current = !open;
    inUse.current = !open;
    setOpen(!open);
  };
  const connect = (to: string) => {
    inUse.current = false;
    onConnect(to);
  };
  const pick = (picked: string) => {
    if (picked !== url) connect(picked);
    else if (status === 'connected') setOpen(false);
    else {
      inUse.current = false;
      onReload();
    }
  };

  return (
    <section
      ref={rootRef}
      className="connection"
      aria-label="연결된 프로토타입"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        setOpen(false);
        toggleRef.current?.focus();
      }}
    >
      <button
        ref={toggleRef}
        className="connection-name"
        aria-expanded={open}
        aria-controls="connection-form"
        onClick={toggle}
        title={app?.description ? `${name}\n${app.description}` : name}
      >
        <span>{name}</span>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={14} />
      </button>
      <div className="connection-row">
        <span className={`status status-${status}`} role="status">
          {status === 'loading' ? <Icon name="loading" className="spin" size={12} /> : <span className={`dot dot-${status}`} aria-hidden />}
          {STATUS_LABEL[status]}
        </span>
        <button className="btn small" onClick={onReload} title="프로토타입 페이지를 다시 불러옵니다. 수정한 코드가 반영되고 기록은 유지됩니다.">
          새로고침
        </button>
      </div>

      {open && (
        <form
          id="connection-form"
          className="connection-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (edited) connect(next);
          }}
        >
          <label className="connection-label" htmlFor="prototype-url">
            프로토타입 주소
          </label>
          <div className="url-field" title={draft}>
            <Icon name="link" size={13} />
            <input ref={inputRef} id="prototype-url" value={draft} onChange={(e) => setDraft(e.target.value)} autoComplete="off" spellCheck={false} />
          </div>
          <button type="submit" className="btn small primary" disabled={!edited}>
            연결
          </button>
          {recent.length > 0 && (
            <>
              <span className="connection-label recent-label" id="recent-label">
                최근
              </span>
              <ul className="recent" aria-labelledby="recent-label">
                {recent.map((r) => (
                  <li key={r.url}>
                    <button type="button" onClick={() => pick(r.url)} aria-current={r.url === url ? 'true' : undefined} title={r.url}>
                      <span className="recent-name">{r.name ?? shortAddress(r.url)}</span>
                      {r.name && <span className="recent-url">{shortAddress(r.url)}</span>}
                      {r.url === url && <Icon name="check" size={12} />}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </form>
      )}
    </section>
  );
}
