import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Manifest, ManifestNode, ManifestScreen } from '@prototypebench/sdk';
import { FlowTree } from './FlowTree';
import { Icon } from './Icon';

interface Props {
  manifest: Manifest;
  current: string | null;
  onJump: (screen: string) => void;
  /** Set a value of a screen (search results for a sub-state use it after jumping). */
  onSet: (screen: string, key: string, value: unknown) => void;
}

type Mode = 'groups' | 'flow';
const MODE_KEY = 'prototypebench.treeMode';

interface Result {
  screen: ManifestScreen;
  path: string;
  /** A select option of the screen whose label matched, e.g. a sub-state. */
  option?: { key: string; value: string; label: string };
}

export function ScreenTree({ manifest, current, onJump, onSet }: Props) {
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) === 'flow' ? 'flow' : 'groups'));
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchScreens(manifest, query), [manifest, query]);
  const choose = (next: Mode) => {
    setMode(next);
    localStorage.setItem(MODE_KEY, next);
  };
  const open = (result: Result) => {
    onJump(result.screen.id);
    if (result.option) onSet(result.screen.id, result.option.key, result.option.value);
  };

  return (
    <nav className="tree-nav" aria-label="화면 목록">
      <div className="search">
        <Icon name="search" size={14} />
        <input
          ref={inputRef}
          type="text"
          placeholder="화면·상태 찾기"
          aria-label="화면이나 상태 찾기"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) open(results[0]);
            if (e.key === 'Escape') setQuery('');
          }}
        />
        {query && (
          <button
            className="icon-btn small"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="검색어 지우기"
            title="검색어 지우기 (Esc)"
          >
            <Icon name="close" size={13} />
          </button>
        )}
      </div>

      {!query && (
        <div className="view-toggle" role="group" aria-label="보기 방식">
          <button aria-pressed={mode === 'groups'} onClick={() => choose('groups')} title="어댑터에 선언한 그룹 순서대로">
            <Icon name="folder" size={13} />
            그룹별
          </button>
          <button aria-pressed={mode === 'flow'} onClick={() => choose('flow')} title="진입점부터 이동할 수 있는 화면을 펼쳐 봅니다">
            <Icon name="flow" size={13} />
            경로별
          </button>
        </div>
      )}

      {query ? (
        <>
          <div className="tree-head">
            <span className="section-label">검색 결과 {results.length}</span>
          </div>
          <ul className="tree-list">
            {results.map((r) => (
              <li key={`${r.screen.id}:${r.option?.key ?? ''}:${r.option?.value ?? ''}`}>
                <button className={`tree-item search-item ${!r.option && r.screen.id === current ? 'active' : ''}`} onClick={() => open(r)}>
                  <span className="tree-label">
                    {r.screen.title}
                    {r.option && (
                      <>
                        <span className="crumb-sep"> › </span>
                        <mark>{r.option.label}</mark>
                      </>
                    )}
                  </span>
                  <span className="tree-meta">{r.path}</span>
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="empty">"{query}"와 맞는 화면이나 상태가 없습니다.</li>}
          </ul>
        </>
      ) : mode === 'groups' ? (
        <GroupTree manifest={manifest} current={current} onJump={onJump} />
      ) : (
        <FlowTree manifest={manifest} current={current} onJump={onJump} />
      )}
    </nav>
  );
}

/** Screens whose name matches, then screens with a matching select option (sub-states). */
function searchScreens(manifest: Manifest, query: string): Result[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const screens: Result[] = [];
  const options: Result[] = [];
  const walk = (nodes: ManifestNode[], path: string[]) => {
    for (const node of nodes) {
      if (node.kind === 'group') {
        walk(node.children, [...path, node.title]);
        continue;
      }
      const where = path.join(' / ');
      if (node.title.toLowerCase().includes(q) || node.id.toLowerCase().includes(q)) screens.push({ screen: node, path: where });
      for (const [key, spec] of Object.entries(node.fields)) {
        if (spec.kind !== 'select') continue;
        for (const o of spec.options) {
          // Empty and "@…" values are adapter status markers, not states to open.
          if (o.value !== '' && !o.value.startsWith('@') && o.label.toLowerCase().includes(q)) options.push({ screen: node, path: where, option: { key, value: o.value, label: o.label } });
        }
      }
    }
  };
  walk(manifest.tree, []);
  return [...screens, ...options];
}

function GroupTree({ manifest, current, onJump }: Omit<Props, 'onSet'>) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Keep the current screen in view when it changes and when this view opens.
  useLayoutEffect(() => {
    if (current) itemRefs.current.get(current)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const render = (nodes: ManifestNode[], depth: number) =>
    nodes.map((node) => {
      if (node.kind === 'group') {
        const open = !collapsed.has(node.id);
        return (
          <li key={node.id}>
            <button className="tree-group" onClick={() => toggle(node.id)} aria-expanded={open} style={{ paddingLeft: 8 + depth * 12 }}>
              <Icon name={open ? 'chevron-down' : 'chevron-right'} size={12} />
              {node.title}
            </button>
            {open && <ul>{render(node.children, depth + 1)}</ul>}
          </li>
        );
      }
      const isCurrent = node.id === current;
      return (
        <li key={node.id}>
          <button
            ref={(el) => {
              if (el) itemRefs.current.set(node.id, el);
              else itemRefs.current.delete(node.id);
            }}
            className={`tree-item ${isCurrent ? 'active' : ''}`}
            style={{ paddingLeft: 26 + Math.max(0, depth - 1) * 12 }}
            onClick={() => onJump(node.id)}
            title={node.description}
            aria-current={isCurrent ? 'page' : undefined}
          >
            <span className="tree-label">{node.title}</span>
            {node.entryPoint && (
              <span className="entry-mark" title={`외부 진입: ${node.entryPoint}`}>
                <Icon name="login" size={13} />
                <span className="sr-only">외부 진입: {node.entryPoint}</span>
              </span>
            )}
          </button>
        </li>
      );
    });

  return <ul className="tree-list">{render(manifest.tree, 0)}</ul>;
}
