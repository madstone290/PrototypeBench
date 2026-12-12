import { useMemo, useState } from 'react';
import type { Manifest } from '@prototypebench/sdk';
import { layoutFlow, NODE_H, NODE_W } from '../flowLayout';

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
      <div className="flow-legend">
        <span>
          <i className="lg current" /> 현재 화면
        </span>
        <span>
          <i className="lg visited" /> 방문한 화면
        </span>
        <span>
          <i className="lg edge" /> 직접 이동한 경로
        </span>
        <button className="small" aria-pressed={fit} onClick={() => setFit((f) => !f)} title="흐름도를 영역 너비에 맞춥니다">
          {fit ? '맞춤' : '100%'}
        </button>
      </div>
      <p className="flow-hint">노드를 누르면 그 화면으로 바로 진입합니다. 점선은 되돌아가는 경로입니다.</p>
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        width={fit ? undefined : layout.width}
        height={fit ? undefined : layout.height}
        style={fit ? { width: '100%', maxWidth: layout.width, height: 'auto' } : undefined}
        role="img"
        aria-label="화면 흐름도"
      >
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" className="arrow-head" />
          </marker>
          <marker id="arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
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
              <rect width={NODE_W} height={NODE_H} rx={10} />
              <text x={NODE_W / 2} y={NODE_H / 2} dominantBaseline="central" textAnchor="middle">
                {n.title}
              </text>
              {n.id === manifest.entry && (
                <text x={10} y={-6} className="node-entry">
                  시작
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
