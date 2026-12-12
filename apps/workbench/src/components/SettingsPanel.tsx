import type { Manifest, Snapshot, ToPrototype } from '@prototypebench/sdk';
import { formatValue, screenMap } from '../describe';
import { FieldEditor } from './FieldEditor';

interface Props {
  manifest: Manifest;
  snapshot: Snapshot;
  send: (message: ToPrototype) => void;
}

export function SettingsPanel({ manifest, snapshot, send }: Props) {
  const screen = snapshot.screen ? screenMap(manifest).get(snapshot.screen) : undefined;
  const globalKeys = Object.keys(manifest.global);
  const screenKeys = screen ? Object.keys(screen.fields) : [];
  const enterWith = screen ? Object.entries(screen.enterWith) : [];

  return (
    <div className="settings">
      <section aria-labelledby="sec-screen">
        <header className="section-head">
          <div>
            <h3 id="sec-screen">현재 화면{screen ? ` · ${screen.title}` : ''}</h3>
            {screen?.description && <p className="section-desc">{screen.description}</p>}
          </div>
          {screen && screenKeys.length > 0 && (
            <button className="small" onClick={() => send({ type: 'reset-screen', screen: screen.id })}>
              초기화
            </button>
          )}
        </header>
        {!screen && <p className="empty">아직 화면이 없습니다. 진입점부터 시작하거나 트리에서 화면을 고르세요.</p>}
        {screen && screenKeys.length === 0 && <p className="empty">이 화면에는 바꿀 수 있는 값이 없습니다.</p>}
        {screen &&
          screenKeys.map((key) => (
            <FieldEditor
              key={`${screen.id}.${key}`}
              id={`f-${screen.id}-${key}`}
              spec={screen.fields[key]!}
              value={snapshot.screens[screen.id]?.[key]}
              onChange={(value) => send({ type: 'set', scope: 'screen', screen: screen.id, key, value })}
            />
          ))}
        {enterWith.length > 0 && (
          <p className="enter-with">
            바로 진입 시 적용:{' '}
            {enterWith.map(([k, v]) => `${manifest.global[k]?.label ?? k} = ${formatValue(v, manifest.global[k])}`).join(', ')}
          </p>
        )}
      </section>

      {globalKeys.length > 0 && (
        <section aria-labelledby="sec-global">
          <header className="section-head">
            <div>
              <h3 id="sec-global">앱 전체</h3>
              <p className="section-desc">화면을 옮겨도 유지되는 값</p>
            </div>
          </header>
          {globalKeys.map((key) => (
            <FieldEditor
              key={key}
              id={`f-global-${key}`}
              spec={manifest.global[key]!}
              value={snapshot.global[key]}
              onChange={(value) => send({ type: 'set', scope: 'global', key, value })}
            />
          ))}
        </section>
      )}
    </div>
  );
}
