import { useState } from 'react';
import type { Manifest, ManifestNode } from '@prototypebench/sdk';
import { Icon } from './Icon';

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
      if (node.kind === 'group') {
        const open = !collapsed.has(node.id);
        return (
          <li key={node.id}>
            <button className="drawer-headline title-small" onClick={() => toggle(node.id)} aria-expanded={open}>
              <span>{node.title}</span>
              <Icon name={open ? 'expand_less' : 'expand_more'} />
            </button>
            {open && <ul>{render(node.children, depth + 1)}</ul>}
          </li>
        );
      }
      const isCurrent = node.id === current;
      const wasVisited = visited.has(node.id);
      return (
        <li key={node.id}>
          <button
            className={`drawer-item label-large ${isCurrent ? 'active' : ''}`}
            onClick={() => onJump(node.id)}
            title={node.description ? `${node.description} · 바로 진입` : '이 화면으로 바로 진입'}
            aria-current={isCurrent ? 'page' : undefined}
          >
            <Icon name={isCurrent ? 'radio_button_checked' : wasVisited ? 'check_circle' : 'radio_button_unchecked'} filled={isCurrent} />
            <span className="drawer-label">{node.title}</span>
            {node.id === manifest.entry && <span className="badge label-small">시작</span>}
            {wasVisited && !isCurrent && <span className="sr-only">(방문함)</span>}
          </button>
        </li>
      );
    });

  return (
    <nav className="drawer" aria-label="화면 트리">
      <button className="fab-extended label-large" onClick={onRestart}>
        <Icon name="play_arrow" filled />
        진입점부터 시작
      </button>
      <ul className="drawer-list">{render(manifest.tree, 0)}</ul>
      <p className="drawer-hint body-small">화면을 누르면 기본 상태로 그 화면에 바로 들어갑니다.</p>
    </nav>
  );
}
