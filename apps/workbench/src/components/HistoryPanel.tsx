import { useEffect, useRef, useState } from 'react';
import type { Manifest } from '@prototypebench/sdk';
import { clock, describeEvent } from '../describe';
import type { HistoryEntry } from '../session';
import { Icon } from './Icon';

interface Props {
  manifest: Manifest;
  history: HistoryEntry[];
  /** Moves the adapter did not declare ("from->to"), flagged in the log. */
  undeclared: Set<string>;
  onRestore: (entry: HistoryEntry) => void;
  onClear: () => void;
}

/** Value changes the prototype's own code made, as opposed to the person or the panel. */
const isAppStateChange = (entry: HistoryEntry) => entry.event.kind === 'state' && entry.event.via === 'app';

/** An event log, newest at the bottom, like a console. */
export function HistoryPanel({ manifest, history, undeclared, onRestore, onClear }: Props) {
  const listRef = useRef<HTMLOListElement>(null);
  const [showAppChanges, setShowAppChanges] = useState(true);
  const lastId = history[history.length - 1]?.id;
  const shown = showAppChanges ? history : history.filter((e) => !isAppStateChange(e));
  // The entry the latest "go back" returned to, highlighted so it is easy to find.
  const lastRestore = [...history].reverse().find((e) => e.event.kind === 'restore');
  const restoredId = lastRestore?.event.kind === 'restore' ? lastRestore.event.target?.id : undefined;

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
          const e = entry.event;
          const notDeclared = e.kind === 'navigate' && !e.jump && !!e.from && undeclared.has(`${e.from}->${e.screen}`);
          const isNow = entry.id === lastId;
          return (
            <li
              key={entry.id}
              className={`log-row tone-${notDeclared ? 'warn' : d.tone} ${isNow ? 'now' : ''} ${entry.id === restoredId ? 'restored' : ''}`}
              aria-current={isNow ? 'step' : undefined}
            >
              <time className="log-time">{clock(entry.time)}</time>
              <span className="log-kind" title={d.via ? `${d.tag} · ${d.via}에서` : d.tag}>
                <Icon name={notDeclared ? 'warning' : d.icon} size={13} />
                {d.tag}
              </span>
              <span className="log-text">
                {d.text}
                {notDeclared && <span className="log-flag" title="어댑터 links에 없는 이동이에요">선언 안 됨</span>}
                {d.via === '패널' && <span className="log-via">패널</span>}
                {isNow && <span className="log-now">지금</span>}
              </span>
              {!isNow && (
                <button className="icon-btn small log-restore" onClick={() => onRestore(entry)} aria-label={`${clock(entry.time)} 지점으로 되돌리기`} title="이 기록 직후의 화면과 상태로 되돌리기">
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
