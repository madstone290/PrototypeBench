import { useEffect, useRef, useState } from 'react';
import type { Manifest, Snapshot } from '@prototypebench/sdk';
import { describeEvent } from '../describe';
import type { HistoryEntry } from '../session';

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
        <span>{history.length}개 기록</span>
        <label className="history-filter">
          <input type="checkbox" checked={showAppChanges} onChange={(e) => setShowAppChanges(e.target.checked)} />
          앱이 바꾼 값 표시
        </label>
        {history.length > 0 && (
          <button className="link" onClick={onClear}>
            비우기
          </button>
        )}
      </div>
      {history.length === 0 && <p className="empty">아직 기록이 없습니다.</p>}
      <ol ref={listRef} className="history-list">
        {shown.map((entry) => {
          const d = describeEvent(entry.event, manifest);
          const isLast = entry.id === lastId;
          return (
            <li key={entry.id} className={`history-item tone-${d.tone}`}>
              <div className="history-meta">
                <span className="tag">{d.tag}</span>
                {d.via && <span className="via">{d.via}</span>}
                <time>{time(entry.time)}</time>
              </div>
              <div className="history-text">{d.text}</div>
              {!isLast && (
                <button className="restore small" onClick={() => onRestore(entry.snapshot)} title="이 기록 직후의 화면과 상태로 되돌립니다">
                  ↩ 이 지점으로
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
