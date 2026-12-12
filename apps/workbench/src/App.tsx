import { useMemo, useState } from 'react';
import { ScreenTree } from './components/ScreenTree';
import { SettingsPanel } from './components/SettingsPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { FlowView } from './components/FlowView';
import { DEVICES, Viewport, type DeviceId } from './components/Viewport';
import { usePrototype } from './usePrototype';
import { traversedLinks, visitedScreens } from './session';

const DEFAULT_URL = import.meta.env.VITE_PROTOTYPE_URL ?? 'http://localhost:5174/';
const URL_KEY = 'prototypebench.url';
const DEVICE_KEY = 'prototypebench.device';

const STATUS_LABEL = { loading: '연결 중', connected: '연결됨', timeout: '응답 없음' } as const;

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
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden>
            ◧
          </span>
          PrototypeBench
        </div>
        <div className="app-name">{manifest?.app.name ?? '프로토타입 없음'}</div>
        <form
          className="url-form"
          onSubmit={(e) => {
            e.preventDefault();
            applyUrl();
          }}
        >
          <label htmlFor="proto-url" className="sr-only">
            프로토타입 주소
          </label>
          <input id="proto-url" value={urlDraft} onChange={(e) => setUrlDraft(e.target.value)} spellCheck={false} />
          <button type="submit">연결</button>
        </form>
        <span className={`status status-${status}`}>
          <i aria-hidden />
          {STATUS_LABEL[status]}
        </span>
        <button onClick={reload} title="프로토타입 페이지를 다시 불러옵니다">
          새로고침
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
          <p className="empty pad">프로토타입이 연결되면 화면 트리가 나타납니다.</p>
        )}
      </aside>

      <main className="center">
        <div className="center-bar">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={centerTab === 'screen'} onClick={() => setCenterTab('screen')}>
              화면
            </button>
            <button role="tab" aria-selected={centerTab === 'flow'} onClick={() => setCenterTab('flow')} disabled={!ready}>
              흐름도
            </button>
          </div>
          {centerTab === 'screen' && (
            <div className="devices" role="group" aria-label="화면 크기">
              {DEVICES.map((d) => (
                <button
                  key={d.id}
                  aria-pressed={device === d.id}
                  onClick={() => {
                    setDevice(d.id);
                    localStorage.setItem(DEVICE_KEY, d.id);
                  }}
                >
                  {d.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="center-body">
          <div className="screen-pane" hidden={centerTab !== 'screen'}>
            <Viewport url={url} frameKey={frameKey} iframeRef={iframeRef} onFrameLoad={onFrameLoad} device={device} status={status} />
          </div>
          {centerTab === 'flow' && ready && (
            <FlowView manifest={manifest} current={snapshot.screen} visited={visited} traversed={traversed} onJump={jump} />
          )}
        </div>
      </main>

      <aside className="right">
        <div className="tabs side-tabs" role="tablist">
          <button role="tab" aria-selected={sideTab === 'settings'} onClick={() => setSideTab('settings')}>
            설정
          </button>
          <button role="tab" aria-selected={sideTab === 'history'} onClick={() => setSideTab('history')}>
            히스토리{session.history.length > 0 ? ` ${session.history.length}` : ''}
          </button>
        </div>
        {!ready && <p className="empty pad">프로토타입이 연결되면 설정을 바꿀 수 있습니다.</p>}
        {ready && sideTab === 'settings' && <SettingsPanel manifest={manifest} snapshot={snapshot} send={send} />}
        {ready && sideTab === 'history' && (
          <HistoryPanel
            manifest={manifest}
            history={session.history}
            onRestore={(s) => send({ type: 'restore', snapshot: s })}
            onClear={clearHistory}
          />
        )}
      </aside>
    </div>
  );
}
