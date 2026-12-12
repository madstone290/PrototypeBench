import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Manifest } from '@prototypebench/sdk';
import { screenMap } from '../describe';
import { entryPoints, pathKey, revealKeys, visibleRows, type TreeRow } from '../navTree';
import { Icon } from './Icon';

interface Props {
  manifest: Manifest;
  current: string | null;
  onJump: (screen: string) => void;
}

/**
 * IDE-explorer style tree: external entry points at the root, each screen
 * expanding into the screens it can move to.
 */
export function FlowTree({ manifest, current, onJump }: Props) {
  const screens = useMemo(() => screenMap(manifest), [manifest]);
  const roots = useMemo(() => entryPoints(manifest), [manifest]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(roots.map((s) => pathKey([s.id]))));
  const rows = useMemo(() => visibleRows(manifest, expanded), [manifest, expanded]);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());

  // When the current screen changes and no open branch shows it, open the
  // shortest path to it. Collapsing by hand afterwards is respected.
  useEffect(() => {
    if (!current) return;
    setExpanded((prev) => {
      if (visibleRows(manifest, prev).some((r) => r.id === current)) return prev;
      const keys = revealKeys(manifest, current);
      return keys.length > 0 ? new Set([...prev, ...keys]) : prev;
    });
  }, [current, manifest]);

  useEffect(() => {
    if (!current) return;
    const row = rows.find((r) => r.id === current);
    if (row) rowRefs.current.get(row.key)?.scrollIntoView({ block: 'nearest' });
    // Scroll only when the current screen changes, not on every expand.
  }, [current]);

  const setOpen = (key: string, open: boolean) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (open) next.add(key);
      else next.delete(key);
      return next;
    });

  const focusRow = (row: TreeRow | undefined) => {
    if (!row) return;
    setFocusKey(row.key);
    rowRefs.current.get(row.key)?.focus();
  };

  const onKeyDown = (e: KeyboardEvent, row: TreeRow, index: number) => {
    const handled = () => e.preventDefault();
    switch (e.key) {
      case 'ArrowDown':
        handled();
        focusRow(rows[index + 1]);
        break;
      case 'ArrowUp':
        handled();
        focusRow(rows[index - 1]);
        break;
      case 'ArrowRight':
        handled();
        if (row.expandable && !row.expanded) setOpen(row.key, true);
        else if (row.expanded) focusRow(rows[index + 1]);
        break;
      case 'ArrowLeft':
        handled();
        if (row.expanded) setOpen(row.key, false);
        else focusRow(rows.find((r) => r.key === row.parentKey));
        break;
      case 'Home':
        handled();
        focusRow(rows[0]);
        break;
      case 'End':
        handled();
        focusRow(rows[rows.length - 1]);
        break;
      case 'Enter':
      case ' ':
        handled();
        onJump(row.id);
        break;
    }
  };

  const tabbable = rows.some((r) => r.key === focusKey) ? focusKey : (rows[0]?.key ?? null);

  return (
    <div className="flow-tree">
      <div className="flow-tree-bar">
        <span title="외부에서 들어올 수 있는 화면이 맨 위에 있어요. 경로 위쪽에 이미 있는 화면은 ↰ 표시로 끝나요.">진입점 {roots.length}개</span>
        <button className="icon-btn small" onClick={() => setExpanded(new Set())} aria-label="모두 접기" title="모두 접기">
          <Icon name="collapse-all" size={14} />
        </button>
      </div>
      <div role="tree" aria-label="이동 흐름" className="nav-tree">
        {rows.map((row, index) => {
          const def = screens.get(row.id);
          if (!def) return null;
          const isCurrent = row.id === current;
          return (
            <div
              key={row.key}
              ref={(el) => {
                if (el) rowRefs.current.set(row.key, el);
                else rowRefs.current.delete(row.key);
              }}
              role="treeitem"
              aria-level={row.level}
              aria-posinset={row.posinset}
              aria-setsize={row.setsize}
              aria-expanded={row.expandable ? row.expanded : undefined}
              aria-selected={isCurrent}
              tabIndex={row.key === tabbable ? 0 : -1}
              className={`tree-row ${isCurrent ? 'active' : ''} ${row.cycle ? 'cycle' : ''}`}
              style={{ '--level': row.level - 1 } as CSSProperties}
              title={row.cycle ? `${def.title} · 이 경로 위쪽에 이미 있는 화면` : `${def.title} · 바로 진입`}
              onClick={() => {
                setFocusKey(row.key);
                onJump(row.id);
              }}
              onKeyDown={(e) => onKeyDown(e, row, index)}
            >
              <span
                className={`twisty ${row.expanded ? 'open' : ''}`}
                aria-hidden
                onClick={(e) => {
                  if (!row.expandable) return;
                  e.stopPropagation();
                  setFocusKey(row.key);
                  setOpen(row.key, !row.expanded);
                }}
              >
                {row.expandable && <Icon name="chevron-right" size={12} />}
              </span>
              <span className="tree-label">{def.title}</span>
              {row.level === 1 && def.entryPoint && <span className="tag">{def.entryPoint}</span>}
              {row.cycle && (
                <>
                  <Icon name="cycle" size={12} className="cycle-icon" />
                  <span className="sr-only">(이 경로 위쪽에 있음)</span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
