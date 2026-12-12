import { useEffect, useRef, useState } from 'react';
import type { Manifest, Snapshot } from '@prototypebench/sdk';
import { describeEvent } from '../describe';
import type { HistoryEntry } from '../session';
import { Icon } from './Icon';

interface Props {
  manifest: Manifest;
  history: HistoryEntry[];
  onRestore: (snapshot: Snapshot) => void;
  onClear: () => void;
}

const pad = (n: number) => String(n).padStart(2, '0');
const time = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** Value changes the prototype's own code made, as opposed to the person or the panel. */
const isAppStateChange = (entry: HistoryEntry) => entry.event.kind === 'state' && entry.event.via === 'app';

export function HistoryPanel({ manifest, history, onRestore, onClear }: Props) {
  const listRef = useRef<HTMLOListElement>(null);
  const [showAppChanges, setShowAppChanges] = useState(true);
  const lastId = history[history.length - 1]?.id;
  const shown = showAppChanges ? history : history.filter((e) => !isAppStateChange(e));

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest' });
  }, [shown.length]);

  return (
    <div className="history">
      <div className="history-bar">
        <button className={`chip filter label-large ${showAppChanges ? 'selected' : ''}`} aria-pressed={showAppChanges} onClick={() => setShowAppChanges((v) => !v)}>
          {showAppChanges && <Icon name="check" />}
          앱이 바꾼 값
        </button>
        <span className="body-small supporting">{history.length}개</span>
        <button className="btn text" onClick={onClear} disabled={history.length === 0}>
          <Icon name="delete_sweep" />
          비우기
        </button>
      </div>
      {history.length === 0 && <p className="empty body-medium">아직 기록이 없습니다.</p>}
      <ol ref={listRef} className="history-list">
        {shown.map((entry) => {
          const d = describeEvent(entry.event, manifest);
          const isLast = entry.id === lastId;
          return (
            <li key={entry.id} className={`history-item tone-${d.tone}`}>
              <span className="avatar">
                <Icon name={d.icon} />
              </span>
              <div className="list-text">
                <span className="label-medium overline">
                  {d.tag}
                  {d.via && ` · ${d.via}`}
                </span>
                <span className="body-medium history-text">{d.text}</span>
              </div>
              <div className="history-trailing">
                <time className="label-small supporting">{time(entry.time)}</time>
                {!isLast && (
                  <button className="icon-btn small restore" onClick={() => onRestore(entry.snapshot)} aria-label="이 지점으로 되돌리기" title="이 기록 직후의 화면과 상태로 되돌립니다">
                    <Icon name="undo" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
