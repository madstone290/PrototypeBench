import { useState } from 'react';
import type { Manifest, ManifestNode } from '@prototypebench/sdk';

interface Props {
  manifest: Manifest;
  current: string | null;
  visited: Set<string>;
  onJump: (screen: string) => void;
  onRestart: () => void;
}

export function ScreenTree({ manifest, current, visited, onJump, onRestart }: Props) {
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
      const indent = { paddingLeft: 12 + depth * 14 };
      if (node.kind === 'group') {
        const open = !collapsed.has(node.id);
        return (
          <li key={node.id}>
            <button className="tree-row tree-group" style={indent} onClick={() => toggle(node.id)} aria-expanded={open}>
              <span className={`chevron ${open ? 'open' : ''}`} aria-hidden>
                ▸
              </span>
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
            className={`tree-row tree-screen ${isCurrent ? 'current' : ''}`}
            style={indent}
            onClick={() => onJump(node.id)}
            title={node.description ?? `${node.title} 화면으로 바로 진입`}
            aria-current={isCurrent ? 'page' : undefined}
          >
            <span className={`dot ${visited.has(node.id) ? 'visited' : ''}`} aria-hidden />
            <span className="tree-title">{node.title}</span>
            {node.id === manifest.entry && <span className="badge">시작</span>}
          </button>
        </li>
      );
    });

  return (
    <nav className="tree" aria-label="화면 트리">
      <div className="pane-head">
        <span>화면</span>
      </div>
      <button className="restart" onClick={onRestart}>
        ▶ 진입점부터 시작
      </button>
      <ul className="tree-list">{render(manifest.tree, 0)}</ul>
      <p className="hint">화면을 누르면 기본 상태로 그 화면에 바로 들어갑니다.</p>
    </nav>
  );
}
