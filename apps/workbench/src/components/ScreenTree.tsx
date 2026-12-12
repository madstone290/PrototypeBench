import { useState } from 'react';
import type { Manifest, ManifestNode } from '@prototypebench/sdk';
import { FlowTree } from './FlowTree';
import { Icon } from './Icon';

interface Props {
  manifest: Manifest;
  current: string | null;
  visited: Set<string>;
  onJump: (screen: string) => void;
  onRestart: () => void;
}

type Mode = 'groups' | 'flow';
const MODE_KEY = 'prototypebench.treeMode';
const MODES: { id: Mode; label: string; icon: string }[] = [
  { id: 'groups', label: '그룹별', icon: 'folder' },
  { id: 'flow', label: '이동 흐름', icon: 'account_tree' },
];

export function ScreenTree({ manifest, current, visited, onJump, onRestart }: Props) {
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) === 'flow' ? 'flow' : 'groups'));

  return (
    <nav className="drawer" aria-label="화면 탐색">
      <button className="fab-extended label-large" onClick={onRestart}>
        <Icon name="play_arrow" filled />
        진입점부터 시작
      </button>

      <div className="segmented drawer-modes" role="group" aria-label="탐색 방식">
        {MODES.map((m) => (
          <button
            key={m.id}
            className="segment label-large"
            aria-pressed={mode === m.id}
            onClick={() => {
              setMode(m.id);
              localStorage.setItem(MODE_KEY, m.id);
            }}
          >
            <Icon name={mode === m.id ? 'check' : m.icon} />
            {m.label}
          </button>
        ))}
      </div>

      {mode === 'groups' ? (
        <GroupTree manifest={manifest} current={current} visited={visited} onJump={onJump} />
      ) : (
        <FlowTree manifest={manifest} current={current} visited={visited} onJump={onJump} />
      )}

      <p className="drawer-hint body-small">
        {mode === 'groups'
          ? '화면을 누르면 기본 상태로 그 화면에 바로 들어갑니다.'
          : '외부에서 들어올 수 있는 화면부터, 각 화면에서 이동할 수 있는 화면을 펼쳐 봅니다. ↷ 표시는 이 경로 위쪽에 이미 있는 화면입니다.'}
      </p>
    </nav>
  );
}

function GroupTree({ manifest, current, visited, onJump }: Omit<Props, 'onRestart'>) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const render = (nodes: ManifestNode[]) =>
    nodes.map((node) => {
      if (node.kind === 'group') {
        const open = !collapsed.has(node.id);
        return (
          <li key={node.id}>
            <button className="drawer-headline title-small" onClick={() => toggle(node.id)} aria-expanded={open}>
              <span>{node.title}</span>
              <Icon name={open ? 'expand_less' : 'expand_more'} />
            </button>
            {open && <ul>{render(node.children)}</ul>}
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
            {node.entryPoint && <span className="badge label-small">{node.entryPoint}</span>}
            {wasVisited && !isCurrent && <span className="sr-only">(방문함)</span>}
          </button>
        </li>
      );
    });

  return <ul className="drawer-list">{render(manifest.tree)}</ul>;
}
