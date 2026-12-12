import { useMemo, useState } from 'react';
import { ScreenTree } from './components/ScreenTree';
import { SettingsPanel } from './components/SettingsPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { FlowView } from './components/FlowView';
import { Icon } from './components/Icon';
import { DEVICES, Viewport, type DeviceId } from './components/Viewport';
import { usePrototype } from './usePrototype';
import { traversedLinks, visitedScreens, type Status } from './session';

const DEFAULT_URL = import.meta.env.VITE_PROTOTYPE_URL ?? 'http://localhost:5174/';
const URL_KEY = 'prototypebench.url';
const DEVICE_KEY = 'prototypebench.device';

const STATUS: Record<Status, { label: string; icon: string }> = {
  loading: { label: '연결 중', icon: 'sync' },
  connected: { label: '연결됨', icon: 'link' },
  timeout: { label: '응답 없음', icon: 'link_off' },
};

export function App() {
  const [url, setUrl] = useState(() => localStorage.getItem(URL_KEY) ?? DEFAULT_URL);
  const [urlDraft, setUrlDraft] = useState(url);
  const [device, setDevice] = useState<DeviceId>(() => (localStorage.getItem(DEVICE_KEY) as DeviceId | null) ?? 'phone');
  const [centerTab, setCenterTab] = useState<'screen' | 'flow'>('screen');
  const [sideTab, setSideTab] = useState<'settings' | 'history'>('settings');

  const { iframeRef, frameKey, session, send, onFrameLoad, reload, clearHistory } = usePrototype(url);
  const { manifest, snapshot, status } = session;
  const visited = useMemo(() => visitedScreens(session), [session]);
  const traversed = useMemo(() => traversedLinks(session), [session]);
  const ready = status === 'connected' && manifest && snapshot;
  // The flow view needs a manifest; without a connection show the screen (and its error card).
  const view = ready ? centerTab : 'screen';

  const jump = (screen: string) => {
    send({ type: 'jump', screen });
    setCenterTab('screen');
  };

  const applyUrl = () => {
    const next = urlDraft.trim();
    if (!next) return;
    localStorage.setItem(URL_KEY, next);
    if (next === url) reload();
    else setUrl(next);
  };

  return (
    <div className="app">
      <header className="top-app-bar">
        <div className="brand">
          <Icon name="dashboard_customize" className="brand-icon" />
          <span className="title-large">PrototypeBench</span>
        </div>
        <span className="app-name title-small">{manifest?.app.name ?? '프로토타입 없음'}</span>
        <form
          className="url-form"
          onSubmit={(e) => {
            e.preventDefault();
            applyUrl();
          }}
        >
          <div className="search-field">
            <Icon name="link" />
            <input
              className="body-medium"
              aria-label="프로토타입 주소"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              spellCheck={false}
            />
          </div>
          <button type="submit" className="btn tonal">
            연결
          </button>
        </form>
        <span className={`chip status status-${status} label-large`} role="status">
          <Icon name={STATUS[status].icon} />
          {STATUS[status].label}
        </span>
        <button className="icon-btn" onClick={reload} aria-label="프로토타입 새로고침" title="프로토타입 페이지를 다시 불러옵니다">
          <Icon name="refresh" />
        </button>
      </header>

      <aside className="left">
        {ready ? (
          <ScreenTree
            manifest={manifest}
            current={snapshot.screen}
            visited={visited}
            onJump={jump}
            onRestart={() => {
              send({ type: 'restart' });
              setCenterTab('screen');
            }}
          />
        ) : (
          <p className="empty body-medium pad">프로토타입이 연결되면 화면 트리가 나타납니다.</p>
        )}
      </aside>

      <main className="center">
        <div className="center-bar">
          <div className="tabs" role="tablist" aria-label="가운데 보기">
            <button role="tab" className="tab title-small" aria-selected={view === 'screen'} onClick={() => setCenterTab('screen')}>
              <Icon name="devices" />
              화면
            </button>
            <button role="tab" className="tab title-small" aria-selected={view === 'flow'} onClick={() => setCenterTab('flow')} disabled={!ready}>
              <Icon name="account_tree" />
              흐름도
            </button>
          </div>
          {view === 'screen' && (
            <div className="segmented" role="group" aria-label="화면 크기">
              {DEVICES.map((d) => (
                <button
                  key={d.id}
                  className="segment"
                  aria-pressed={device === d.id}
                  aria-label={d.label}
                  title={d.label}
                  onClick={() => {
                    setDevice(d.id);
                    localStorage.setItem(DEVICE_KEY, d.id);
                  }}
                >
                  <Icon name={device === d.id ? 'check' : d.icon} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="center-body">
          <div className="screen-pane" hidden={view !== 'screen'}>
            <Viewport url={url} frameKey={frameKey} iframeRef={iframeRef} onFrameLoad={onFrameLoad} device={device} status={status} />
          </div>
          {view === 'flow' && ready && (
            <FlowView manifest={manifest} current={snapshot.screen} visited={visited} traversed={traversed} onJump={jump} />
          )}
        </div>
      </main>

      <aside className="right">
        <div className="tabs stretch" role="tablist" aria-label="우측 패널">
          <button role="tab" className="tab title-small" aria-selected={sideTab === 'settings'} onClick={() => setSideTab('settings')}>
            <Icon name="tune" />
            설정
          </button>
          <button role="tab" className="tab title-small" aria-selected={sideTab === 'history'} onClick={() => setSideTab('history')}>
            <Icon name="history" />
            히스토리
            {session.history.length > 0 && <span className="count label-small">{session.history.length}</span>}
          </button>
        </div>
        {!ready && <p className="empty body-medium pad">프로토타입이 연결되면 설정을 바꿀 수 있습니다.</p>}
        {ready && sideTab === 'settings' && <SettingsPanel manifest={manifest} snapshot={snapshot} send={send} />}
        {ready && sideTab === 'history' && (
          <HistoryPanel manifest={manifest} history={session.history} onRestore={(s) => send({ type: 'restore', snapshot: s })} onClear={clearHistory} />
        )}
      </aside>
    </div>
  );
}
