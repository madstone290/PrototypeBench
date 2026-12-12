import { useMemo, useState } from 'react';
import type { Manifest, ManifestNode, ManifestScreen } from '@prototypebench/sdk';
import { FlowTree } from './FlowTree';
import { Icon } from './Icon';

interface Props {
  manifest: Manifest;
  current: string | null;
  onJump: (screen: string) => void;
}

type Mode = 'groups' | 'flow';
const MODE_KEY = 'prototypebench.treeMode';

export function ScreenTree({ manifest, current, onJump }: Props) {
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) === 'flow' ? 'flow' : 'groups'));
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchScreens(manifest, query), [manifest, query]);
  const choose = (next: Mode) => {
    setMode(next);
    localStorage.setItem(MODE_KEY, next);
  };

  return (
    <nav className="tree-nav" aria-label="화면 목록">
      <div className="search">
        <Icon name="search" size={14} />
        <input
          type="search"
          placeholder="화면 찾기"
          aria-label="화면 찾기"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) onJump(results[0].screen.id);
            if (e.key === 'Escape') setQuery('');
          }}
        />
      </div>

      <div className="tree-head">
        <span className="section-label">{query ? `검색 결과 ${results.length}` : mode === 'groups' ? '화면' : '이동 흐름'}</span>
        {!query && (
          <div className="toggle-group" role="group" aria-label="보기 방식">
            <button className="icon-btn small" aria-pressed={mode === 'groups'} onClick={() => choose('groups')} aria-label="그룹별" title="그룹별">
              <Icon name="folder" size={14} />
            </button>
            <button className="icon-btn small" aria-pressed={mode === 'flow'} onClick={() => choose('flow')} aria-label="이동 흐름" title="이동 흐름: 진입점부터 이동할 수 있는 화면을 펼쳐 봅니다">
              <Icon name="flow" size={14} />
            </button>
          </div>
        )}
      </div>

      {query ? (
        <ul className="tree-list">
          {results.map(({ screen, path }) => (
            <li key={screen.id}>
              <button className={`tree-item ${screen.id === current ? 'active' : ''}`} onClick={() => onJump(screen.id)} aria-current={screen.id === current ? 'page' : undefined}>
                <span className="tree-label">{screen.title}</span>
                <span className="tree-meta">{path}</span>
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="empty">"{query}"와 맞는 화면이 없습니다.</li>}
        </ul>
      ) : mode === 'groups' ? (
        <GroupTree manifest={manifest} current={current} onJump={onJump} />
      ) : (
        <FlowTree manifest={manifest} current={current} onJump={onJump} />
      )}
    </nav>
  );
}

function searchScreens(manifest: Manifest, query: string): { screen: ManifestScreen; path: string }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: { screen: ManifestScreen; path: string }[] = [];
  const walk = (nodes: ManifestNode[], path: string[]) => {
    for (const node of nodes) {
      if (node.kind === 'group') walk(node.children, [...path, node.title]);
      else if (node.title.toLowerCase().includes(q) || node.id.toLowerCase().includes(q)) out.push({ screen: node, path: path.join(' / ') });
    }
  };
  walk(manifest.tree, []);
  return out;
}

function GroupTree({ manifest, current, onJump }: Props) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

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
            className={`tree-item ${isCurrent ? 'active' : ''}`}
            style={{ paddingLeft: 26 + Math.max(0, depth - 1) * 12 }}
            onClick={() => onJump(node.id)}
            title={node.description ? `${node.description} · 바로 진입` : '이 화면으로 바로 진입'}
            aria-current={isCurrent ? 'page' : undefined}
          >
            <span className="tree-label">{node.title}</span>
            {node.entryPoint && <span className="tag">{node.entryPoint}</span>}
          </button>
        </li>
      );
    });

  return <ul className="tree-list">{render(manifest.tree, 0)}</ul>;
}
