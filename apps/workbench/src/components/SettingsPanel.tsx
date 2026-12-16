import { fieldStateOf, type Manifest, type Snapshot, type ToPrototype } from '@prototypebench/sdk';
import { formatValue, screenMap } from '../describe';
import { FieldEditor } from './FieldEditor';
import { Icon } from './Icon';

interface Props {
  manifest: Manifest;
  snapshot: Snapshot;
  send: (message: ToPrototype) => void;
}

export function SettingsPanel({ manifest, snapshot, send }: Props) {
  const screen = snapshot.screen ? screenMap(manifest).get(snapshot.screen) : undefined;
  const globalKeys = Object.keys(manifest.global).filter((key) => !fieldStateOf(snapshot, 'global', key).hidden);
  const screenKeys = screen ? Object.keys(screen.fields).filter((key) => !fieldStateOf(snapshot, 'screen', key, screen.id).hidden) : [];
  const allHidden = screen !== undefined && screenKeys.length === 0 && Object.keys(screen.fields).length > 0;
  const enterWith = screen ? Object.entries(screen.enterWith) : [];

  return (
    <div className="settings">
      <section className="prop-section" aria-labelledby="sec-screen">
        <header className="prop-section-head">
          <span className="section-label">현재 화면</span>
          {screen && screenKeys.length > 0 && (
            <button className="link-btn" onClick={() => send({ type: 'reset-screen', screen: screen.id })}>
              모두 기본값
            </button>
          )}
        </header>
        <div className="screen-summary">
          <h3 id="sec-screen">{screen?.title ?? '없음'}</h3>
          {screen?.description && <p>{screen.description}</p>}
        </div>
        {!screen && <p className="empty">아직 화면이 없습니다. 재시작을 누르거나 목록에서 화면을 고르세요.</p>}
        {screen && screenKeys.length === 0 && <p className="empty">{allHidden ? '지금 상태에서는 바꿀 수 있는 값이 없습니다.' : '이 화면에는 바꿀 수 있는 값이 없습니다.'}</p>}
        {screen &&
          screenKeys.map((key) => (
            <FieldEditor
              key={`${screen.id}.${key}`}
              id={`f-${screen.id}-${key}`}
              spec={screen.fields[key]!}
              value={snapshot.screens[screen.id]?.[key]}
              disabled={fieldStateOf(snapshot, 'screen', key, screen.id).disabled}
              onChange={(value) => send({ type: 'set', scope: 'screen', screen: screen.id, key, value })}
            />
          ))}
        {enterWith.length > 0 && (
          <p className="note">
            <Icon name="login" size={13} />
            <span>
              바로 진입 시 함께 적용: {enterWith.map(([k, v]) => `${manifest.global[k]?.label ?? k} ${formatValue(v, manifest.global[k])}`).join(', ')}
            </span>
          </p>
        )}
      </section>

      {globalKeys.length > 0 && (
        <section className="prop-section" aria-labelledby="sec-global">
          <header className="prop-section-head">
            <span id="sec-global" className="section-label">
              앱 전체
            </span>
            <span className="section-hint">화면을 옮겨도 유지</span>
          </header>
          {globalKeys.map((key) => (
            <FieldEditor
              key={key}
              id={`f-global-${key}`}
              spec={manifest.global[key]!}
              value={snapshot.global[key]}
              disabled={fieldStateOf(snapshot, 'global', key).disabled}
              onChange={(value) => send({ type: 'set', scope: 'global', key, value })}
            />
          ))}
        </section>
      )}
    </div>
  );
}
