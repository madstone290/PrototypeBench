import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { normalizeAddress, shortAddress, type RecentPrototype } from '../recent';
import { FOCUS_SETTLE_MS } from '../focusGuard';
import type { Status } from '../session';
import { Icon } from './Icon';
import { RecentList } from './RecentList';

const STATUS_LABEL: Record<Status, string> = { idle: '연결 안 됨', loading: '연결 중', connected: '연결됨', timeout: '응답 없음', error: '어댑터 오류' };

interface Props {
  /** Empty when nothing is connected. */
  url: string;
  status: Status;
  app?: { name: string; description?: string };
  recent: RecentPrototype[];
  onConnect: (url: string) => void;
  onDisconnect: () => void;
  onReload: () => void;
  onForget: (url: string) => void;
}

/**
 * Which prototype is open, with its address tucked away: the name row opens
 * a panel over the screen list with the current connection, a field for a new
 * one and the recent list. Opens by itself when there is no connection, closes
 * once connected.
 */
export function ConnectionPanel({ url, status, app, recent, onConnect, onDisconnect, onReload, onForget }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const rootRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Only a person opening it moves the focus, not a failed connection.
  const focusOnOpen = useRef(false);
  // Opened by a person who has not asked to connect yet: a page that finishes
  // loading meanwhile must not close it under their hands.
  const inUse = useRef(false);

  const failed = status === 'timeout' || status === 'error';
  useEffect(() => {
    if (failed || status === 'idle') setOpen(true);
    // Often just a typo: offer the address to fix, unless another is being typed.
    if (failed) setDraft((typed) => (inUse.current && typed.trim() ? typed : url));
    if (status === 'connected' && !inUse.current) setOpen(false);
  }, [status]);
  useEffect(() => {
    if (open) return;
    inUse.current = false;
    if (status === 'connected') setDraft('');
  }, [open, status]);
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

  const next = normalizeAddress(draft);
  // The address in use can only be asked for again when it did not connect.
  const canConnect = next !== '' && (next !== url || failed);
  const name = url === '' ? '프로토타입 없음' : (app?.name ?? recent.find((r) => r.url === url)?.name ?? shortAddress(url));

  const toggle = () => {
    focusOnOpen.current = !open;
    inUse.current = !open;
    setOpen(!open);
  };
  const connect = (to: string) => {
    inUse.current = false;
    if (to === url) onReload();
    else onConnect(to);
  };
  const disconnect = () => {
    // Given up before it connected: keep the address, it may only need fixing.
    setDraft((typed) => typed.trim() || (status === 'connected' ? '' : url));
    inputRef.current?.focus();
    onDisconnect();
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
        {status !== 'idle' && (
          <button className="btn small" onClick={onReload} title="프로토타입 페이지를 다시 불러옵니다. 수정한 코드가 반영되고 기록은 유지됩니다.">
            새로고침
          </button>
        )}
      </div>

      {open && (
        <div id="connection-form" className="connection-form">
          {url !== '' && (
            <div className="connection-section">
              <span className="connection-label">현재 연결</span>
              <div className="current">
                <div className="current-text" title={url}>
                  <span className="current-name">{name}</span>
                  {name !== shortAddress(url) && <span className="recent-url">{shortAddress(url)}</span>}
                </div>
                <button type="button" className="btn small" onClick={disconnect} title="히스토리와 최근 목록은 남습니다.">
                  {status === 'loading' ? '취소' : '연결 끊기'}
                </button>
              </div>
            </div>
          )}
          <form
            className="connection-section"
            onSubmit={(e) => {
              e.preventDefault();
              if (canConnect) connect(next);
            }}
          >
            <label className="connection-label" htmlFor="prototype-url">
              새 연결
            </label>
            <div className="url-field" title={draft}>
              <Icon name="link" size={13} />
              <input
                ref={inputRef}
                id="prototype-url"
                value={draft}
                placeholder="localhost:5173"
                onChange={(e) => setDraft(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <button type="submit" className="btn small primary" disabled={!canConnect}>
              연결
            </button>
          </form>
          <RecentList recent={recent} url={url} onPick={connect} onForget={onForget} focusFallback={() => inputRef.current?.focus()} />
        </div>
      )}
    </section>
  );
}
