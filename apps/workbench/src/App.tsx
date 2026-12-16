import { useEffect, useMemo, useRef, useState } from 'react';
import { ScreenTree } from './components/ScreenTree';
import { SettingsPanel } from './components/SettingsPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { FlowView } from './components/FlowView';
import { Icon } from './components/Icon';
import { AdapterWarnings } from './components/AdapterWarnings';
import { DEVICES, Viewport, ZOOMS, type DeviceId, type Zoom } from './components/Viewport';
import { usePrototype } from './usePrototype';
import { traversedLinks, undeclaredLinks, visitedScreens, type Status } from './session';

const DEFAULT_URL = import.meta.env.VITE_PROTOTYPE_URL ?? 'http://localhost:5181/';
const URL_KEY = 'prototypebench.url';
const RECENT_KEY = 'prototypebench.recent';
const DEVICE_KEY = 'prototypebench.device';
const ZOOM_KEY = 'prototypebench.zoom';
const MAX_RECENT = 6;

const STATUS_LABEL: Record<Status, string> = { loading: '연결 중', connected: '연결됨', timeout: '응답 없음', error: '어댑터 오류' };

function readRecent(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((u): u is string => typeof u === 'string') : [];
  } catch {
    return [];
  }
}

export function App() {
  const [url, setUrl] = useState(() => localStorage.getItem(URL_KEY) ?? DEFAULT_URL);
  const [urlDraft, setUrlDraft] = useState(url);
  const [recent, setRecent] = useState<string[]>(readRecent);
  const urlInputRef = useRef<HTMLInputElement>(null);
  const [device, setDevice] = useState<DeviceId>(() => (localStorage.getItem(DEVICE_KEY) as DeviceId | null) ?? 'phone');
  const [zoom, setZoom] = useState<Zoom>(() => (localStorage.getItem(ZOOM_KEY) as Zoom | null) ?? 'fit');
  const [centerTab, setCenterTab] = useState<'screen' | 'flow'>('screen');
  const [sideTab, setSideTab] = useState<'settings' | 'history'>('settings');

  const { iframeRef, frameKey, session, send, onFrameLoad, reload, clearHistory, restore } = usePrototype(url);
  const { manifest, snapshot, status } = session;
  const visited = useMemo(() => visitedScreens(session), [session]);
  const traversed = useMemo(() => traversedLinks(session), [session]);
  const undeclared = useMemo(() => undeclaredLinks(session), [session]);
  const ready = status === 'connected' && manifest && snapshot;
  // The flow view needs a manifest; without a connection show the screen (and its error card).
  const view = ready ? centerTab : 'screen';
  const warnings = useMemo(() => [...(manifest?.warnings ?? []), ...session.runtimeWarnings], [manifest, session.runtimeWarnings]);

  // Remember addresses that connected, newest first.
  useEffect(() => {
    if (status !== 'connected') return;
    setRecent((prev) => {
      const next = [url, ...prev.filter((u) => u !== url)].slice(0, MAX_RECENT);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      return next;
    });
  }, [status, url]);

  // Long addresses: show the end (the port and path tell prototypes apart).
  const showUrlEnd = () => {
    const el = urlInputRef.current;
    if (el && document.activeElement !== el) el.scrollLeft = el.scrollWidth;
  };
  useEffect(() => {
    // After layout (fonts, sidebar width) so the scroll width is final.
    const frame = requestAnimationFrame(showUrlEnd);
    return () => cancelAnimationFrame(frame);
  }, [url, status]);

  const jump = (screen: string) => {
    send({ type: 'jump', screen });
    setCenterTab('screen');
  };
  const restart = () => {
    send({ type: 'restart' });
    setCenterTab('screen');
  };

  // One button for both: an edited address connects, the same address loads again.
  const nextUrl = urlDraft.trim();
  const urlEdited = nextUrl !== url;
  const applyUrl = () => {
    if (!nextUrl) return;
    localStorage.setItem(URL_KEY, nextUrl);
    if (urlEdited) setUrl(nextUrl);
    else reload();
  };

  return (
    <div className="app">
      <aside className="sidebar" aria-label="탐색">
        <header className="sidebar-head">
          <div className="brand">
            <span className="brand-mark" aria-hidden />
            PrototypeBench
          </div>
          <div className="project" title={manifest?.app.description}>
            <span className="project-name">{manifest?.app.name ?? '연결된 프로토타입 없음'}</span>
            <span className={`status status-${status}`} role="status">
              {status === 'loading' ? <Icon name="loading" className="spin" size={12} /> : <span className={`dot dot-${status}`} aria-hidden />}
              {STATUS_LABEL[status]}
            </span>
          </div>
          <form
            className="url-form"
            onSubmit={(e) => {
              e.preventDefault();
              applyUrl();
            }}
          >
            <div className="url-field" title={urlDraft}>
              <Icon name="link" size={13} />
              <input
                ref={urlInputRef}
                aria-label="프로토타입 주소"
                list="recent-prototypes"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                onBlur={showUrlEnd}
                spellCheck={false}
              />
              <datalist id="recent-prototypes">
                {recent.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
            <button
              type="submit"
              className="btn small"
              title={urlEdited ? '입력한 주소의 프로토타입에 연결' : '프로토타입 페이지를 다시 불러옵니다. 수정한 코드가 반영되고 기록은 유지됩니다.'}
            >
              {urlEdited ? '연결' : '새로고침'}
            </button>
          </form>
        </header>
        {ready ? (
          <ScreenTree
            manifest={manifest}
            current={snapshot.screen}
            onJump={jump}
            onSet={(screen, key, value) => send({ type: 'set', scope: 'screen', screen, key, value })}
          />
        ) : (
          <p className="empty">프로토타입이 연결되면 화면 목록이 나타납니다.</p>
        )}
      </aside>

      <main className="main">
        <div className="toolbar">
          <div className="tabs" role="tablist" aria-label="가운데 보기">
            <button role="tab" className="tab" aria-selected={view === 'screen'} onClick={() => setCenterTab('screen')}>
              화면
            </button>
            <button role="tab" className="tab" aria-selected={view === 'flow'} onClick={() => setCenterTab('flow')} disabled={!ready}>
              흐름도
              {undeclared.size > 0 && <span className="count warn" title="선언하지 않은 이동">{undeclared.size}</span>}
            </button>
          </div>
          <span className="toolbar-sep" aria-hidden />
          <button
            className="btn ghost"
            onClick={restart}
            disabled={!ready}
            title="모든 값을 기본값으로 되돌리고 진입점부터 다시 시작합니다. 페이지는 다시 불러오지 않습니다."
          >
            <Icon name="restart" size={14} />
            재시작
          </button>
          {view === 'screen' && (
            <>
              <span className="toolbar-sep" aria-hidden />
              <div className="toggle-group" role="group" aria-label="화면 크기">
                {DEVICES.map((d) => (
                  <button
                    key={d.id}
                    className="icon-btn"
                    aria-pressed={device === d.id}
                    aria-label={d.label}
                    title={d.width ? `${d.label} ${d.width}×${d.height}` : d.label}
                    onClick={() => {
                      setDevice(d.id as DeviceId);
                      localStorage.setItem(DEVICE_KEY, d.id);
                    }}
                  >
                    <Icon name={d.icon} />
                  </button>
                ))}
              </div>
              {device !== 'fill' && (
                <label className="zoom" title="화면 배율">
                  <span className="sr-only">화면 배율</span>
                  <select
                    value={String(zoom)}
                    onChange={(e) => {
                      const next = (e.target.value === 'fit' ? 'fit' : Number(e.target.value)) as Zoom;
                      setZoom(next);
                      localStorage.setItem(ZOOM_KEY, String(next));
                    }}
                  >
                    {ZOOMS.map((z) => (
                      <option key={String(z)} value={String(z)}>
                        {z === 'fit' ? '맞춤' : `${Math.round(z * 100)}%`}
                      </option>
                    ))}
                  </select>
                  <Icon name="chevron-down" size={12} />
                </label>
              )}
            </>
          )}
        </div>
        <div className="canvas">
          <div className="screen-pane" hidden={view !== 'screen'}>
            <Viewport
              url={url}
              frameKey={frameKey}
              iframeRef={iframeRef}
              onFrameLoad={onFrameLoad}
              device={device}
              zoom={zoom}
              status={status}
              error={session.error}
            />
          </div>
          {view === 'flow' && ready && (
            <FlowView manifest={manifest} current={snapshot.screen} visited={visited} traversed={traversed} undeclared={undeclared} onJump={jump} />
          )}
        </div>
      </main>

      <aside className="panel" aria-label="설정과 기록">
        <div className="tabs panel-tabs" role="tablist" aria-label="우측 패널">
          <button role="tab" className="tab" aria-selected={sideTab === 'settings'} onClick={() => setSideTab('settings')}>
            설정
          </button>
          <button role="tab" className="tab" aria-selected={sideTab === 'history'} onClick={() => setSideTab('history')}>
            히스토리
            {session.history.length > 0 && <span className="count">{session.history.length}</span>}
          </button>
        </div>
        <div className="panel-body">
          {warnings.length > 0 && <AdapterWarnings warnings={warnings} />}
          {!ready && <p className="empty">프로토타입이 연결되면 값을 바꿀 수 있습니다.</p>}
          {ready && sideTab === 'settings' && <SettingsPanel manifest={manifest} snapshot={snapshot} send={send} />}
          {ready && sideTab === 'history' && (
            <HistoryPanel manifest={manifest} history={session.history} undeclared={undeclared} onRestore={restore} onClear={clearHistory} />
          )}
        </div>
      </aside>
    </div>
  );
}
