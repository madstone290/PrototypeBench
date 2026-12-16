import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Manifest } from '@prototypebench/sdk';
import { screenMap } from '../describe';
import { entryPoints, nextActivePath, pathKey, pathOf, visibleRows, type TreeRow } from '../navTree';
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

  // "Where I am" follows the path actually walked, not just any row of the
  // current screen. A row the person clicked wins for that jump.
  const [activePath, setActivePath] = useState<string[] | null>(null);
  const clickedPath = useRef<string[] | null>(null);
  useEffect(() => {
    if (!current) return;
    const clicked = clickedPath.current;
    clickedPath.current = null;
    setActivePath((prev) => (clicked && clicked[clicked.length - 1] === current ? clicked : nextActivePath(manifest, prev, current)));
  }, [current, manifest]);
  const activeKey = activePath ? pathKey(activePath) : null;

  // Open the branch down to the active row; collapsing by hand afterwards is respected.
  useEffect(() => {
    if (!activePath) return;
    setExpanded((prev) => {
      const keys = activePath.slice(0, -1).map((_, i) => pathKey(activePath.slice(0, i + 1)));
      return keys.every((k) => prev.has(k)) ? prev : new Set([...prev, ...keys]);
    });
  }, [activeKey]);

  useLayoutEffect(() => {
    if (activeKey) rowRefs.current.get(activeKey)?.scrollIntoView({ block: 'nearest' });
  }, [activeKey]);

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
        jumpFrom(row);
        break;
    }
  };

  /** Jump to a row's screen and make that row the active one. */
  const jumpFrom = (row: TreeRow) => {
    const path = pathOf(row.key);
    if (row.id === current) setActivePath(path);
    else clickedPath.current = path;
    onJump(row.id);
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
      <div role="tree" aria-label="경로별 화면" className="nav-tree">
        {rows.map((row, index) => {
          const def = screens.get(row.id);
          if (!def) return null;
          const isActive = row.key === activeKey;
          // Other rows of the current screen (reached another way) only say so on
          // hover: one highlighted row keeps "where I am" in one place.
          const isSameScreen = !isActive && row.id === current;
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
              aria-selected={isActive}
              aria-current={isActive ? 'location' : undefined}
              tabIndex={row.key === tabbable ? 0 : -1}
              className={`tree-row ${isActive ? 'active' : ''} ${row.cycle ? 'cycle' : ''}`}
              style={{ '--level': row.level - 1 } as CSSProperties}
              title={row.cycle ? '이 경로 위쪽에 이미 있는 화면' : isSameScreen ? '지금 화면이지만 다른 경로' : undefined}
              onClick={() => {
                setFocusKey(row.key);
                jumpFrom(row);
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
