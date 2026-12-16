import { useEffect, useRef, useState } from 'react';
import { createRemovals, shortAddress, type RecentPrototype } from '../recent';
import { Icon } from './Icon';

interface Props {
  recent: RecentPrototype[];
  /** The address in use; asking for one that was just removed takes the removal back. */
  url: string;
  onPick: (url: string) => void;
  /** Removes the entry and its history for good. */
  onForget: (url: string) => void;
  /** Where the focus goes when the row holding it disappears. */
  focusFallback: () => void;
}

/**
 * Prototypes that connected before. A removed one leaves an undo in its place
 * for a moment; it is really gone once that runs out, or once the list closes.
 */
export function RecentList({ recent, url, onPick, onForget, focusFallback }: Props) {
  const listRef = useRef<HTMLUListElement>(null);
  const latest = useRef({ onForget, focusFallback });
  latest.current = { onForget, focusFallback };
  const [removing, setRemoving] = useState<string[]>([]);
  const [removals] = useState(() =>
    createRemovals({
      onChange: setRemoving,
      onForget: (gone) => {
        const row = rowOf(listRef.current, gone);
        if (row?.contains(document.activeElement)) latest.current.focusFallback();
        latest.current.onForget(gone);
      },
    }),
  );

  useEffect(() => removals.undo(url), [removals, url]);
  useEffect(() => {
    window.addEventListener('pagehide', removals.flush);
    return () => {
      window.removeEventListener('pagehide', removals.flush);
      removals.flush();
    };
  }, [removals]);

  // The button just pressed is replaced: keep the keyboard in the same row.
  const focusRow = useRef<string | null>(null);
  useEffect(() => {
    if (focusRow.current) rowOf(listRef.current, focusRow.current)?.querySelector('button')?.focus();
    focusRow.current = null;
  }, [removing]);

  const shown = recent.filter((r) => r.url !== url);
  if (shown.length === 0) return null;
  return (
    <div className="connection-section">
      <span className="connection-label" id="recent-label">
        최근
      </span>
      <ul className="recent" aria-labelledby="recent-label" ref={listRef}>
        {shown.map((r) => {
          const name = r.name ?? shortAddress(r.url);
          return (
            <li key={r.url} data-url={r.url}>
              {removing.includes(r.url) ? (
                <>
                  <span className="recent-removed" title={r.url}>
                    {name} 지웠어요
                  </span>
                  <button
                    type="button"
                    className="recent-undo"
                    aria-label={`${name} 지우기 되돌리기`}
                    onClick={() => {
                      focusRow.current = r.url;
                      removals.undo(r.url);
                    }}
                  >
                    되돌리기
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="recent-pick" onClick={() => onPick(r.url)} title={r.url}>
                    <span className="recent-name">{name}</span>
                    {r.name && <span className="recent-url">{shortAddress(r.url)}</span>}
                  </button>
                  <button
                    type="button"
                    className="icon-btn small recent-remove"
                    aria-label={`${name} 지우기`}
                    title="최근 목록과 히스토리에서 지우기"
                    onClick={() => {
                      focusRow.current = r.url;
                      removals.remove(r.url);
                    }}
                  >
                    <Icon name="close" size={12} />
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function rowOf(list: HTMLElement | null, url: string): HTMLElement | undefined {
  return [...(list?.querySelectorAll<HTMLElement>('li') ?? [])].find((li) => li.dataset.url === url);
}
