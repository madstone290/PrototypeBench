import { useMemo, useState } from 'react';
import type { Manifest } from '@prototypebench/sdk';
import { layoutFlow, NODE_H, NODE_W } from '../flowLayout';
import { Icon } from './Icon';

interface Props {
  manifest: Manifest;
  current: string | null;
  visited: Set<string>;
  traversed: Set<string>;
  onJump: (screen: string) => void;
}

export function FlowView({ manifest, current, visited, traversed, onJump }: Props) {
  const layout = useMemo(() => layoutFlow(manifest), [manifest]);
  const [fit, setFit] = useState(true);

  return (
    <div className="flow">
      <div className="flow-bar">
        <ul className="legend body-small" aria-label="범례">
          <li>
            <i className="lg current" /> 현재 화면
          </li>
          <li>
            <i className="lg visited" /> 방문한 화면
          </li>
          <li>
            <i className="lg edge" /> 직접 이동한 경로
          </li>
          <li>
            <i className="lg back" /> 되돌아가는 경로
          </li>
        </ul>
        <button className="icon-btn" aria-pressed={fit} onClick={() => setFit((f) => !f)} aria-label={fit ? '실제 크기로 보기' : '영역에 맞추기'} title={fit ? '실제 크기로 보기' : '영역에 맞추기'}>
          <Icon name={fit ? 'zoom_in' : 'fit_screen'} />
        </button>
      </div>
      <div className="flow-canvas">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          width={fit ? undefined : layout.width}
          height={fit ? undefined : layout.height}
          style={fit ? { width: '100%', maxWidth: layout.width, height: 'auto' } : undefined}
          role="img"
          aria-label="화면 흐름도"
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className="arrow-head" />
            </marker>
            <marker id="arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className="arrow-head hot" />
            </marker>
          </defs>
          {layout.edges.map((e) => {
            const hot = traversed.has(`${e.from}->${e.to}`);
            return (
              <path
                key={`${e.from}->${e.to}`}
                d={e.path}
                className={`edge ${e.direction} ${hot ? 'hot' : ''}`}
                markerEnd={`url(#${hot ? 'arrow-hot' : 'arrow'})`}
              />
            );
          })}
          {layout.nodes.map((n) => {
            const cls = n.id === current ? 'current' : visited.has(n.id) ? 'visited' : '';
            return (
              <g
                key={n.id}
                className={`node ${cls}`}
                transform={`translate(${n.x},${n.y})`}
                onClick={() => onJump(n.id)}
                role="button"
                tabIndex={0}
                aria-label={`${n.title} 화면으로 바로 진입`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onJump(n.id);
                }}
              >
                <rect width={NODE_W} height={NODE_H} rx={12} />
                <text x={NODE_W / 2} y={NODE_H / 2} dominantBaseline="central" textAnchor="middle">
                  {n.title}
                </text>
                {n.id === manifest.entry && (
                  <text x={0} y={-8} className="node-entry">
                    시작
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="flow-hint body-small">노드를 누르면 그 화면으로 바로 진입합니다.</p>
    </div>
  );
}
