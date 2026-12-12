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

/** An event log, newest at the bottom, like a console. */
export function HistoryPanel({ manifest, history, onRestore, onClear }: Props) {
  const listRef = useRef<HTMLOListElement>(null);
  const [showAppChanges, setShowAppChanges] = useState(true);
  const lastId = history[history.length - 1]?.id;
  const shown = showAppChanges ? history : history.filter((e) => !isAppStateChange(e));

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest' });
  }, [shown.length]);

  return (
    <div className="log">
      <div className="log-bar">
        <label className="check">
          <input type="checkbox" checked={showAppChanges} onChange={(e) => setShowAppChanges(e.target.checked)} />
          앱이 바꾼 값 보기
        </label>
        <span className="log-count">
          {shown.length === history.length ? `${history.length}개` : `${shown.length} / ${history.length}개`}
        </span>
        <button className="icon-btn small" onClick={onClear} disabled={history.length === 0} aria-label="기록 비우기" title="기록 비우기">
          <Icon name="trash" size={14} />
        </button>
      </div>
      {history.length === 0 && <p className="empty">아직 기록이 없습니다.</p>}
      <ol ref={listRef} className="log-list">
        {shown.map((entry) => {
          const d = describeEvent(entry.event, manifest);
          return (
            <li key={entry.id} className={`log-row tone-${d.tone}`}>
              <time className="log-time">{time(entry.time)}</time>
              <span className="log-kind" title={d.via ? `${d.tag} · ${d.via}에서` : d.tag}>
                <Icon name={d.icon} size={13} />
                {d.tag}
              </span>
              <span className="log-text">
                {d.text}
                {d.via === '패널' && <span className="log-via">패널</span>}
              </span>
              {entry.id !== lastId && (
                <button className="icon-btn small log-restore" onClick={() => onRestore(entry.snapshot)} aria-label="이 지점으로 되돌리기" title="이 기록 직후의 화면과 상태로 되돌리기">
                  <Icon name="undo" size={13} />
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
