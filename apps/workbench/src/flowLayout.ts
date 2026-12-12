import { flattenScreens, type Manifest } from '@prototypebench/sdk';
import { entryPoints } from './navTree';

export const NODE_W = 140;
export const NODE_H = 42;
const COL_GAP = 28;
const LEVEL_GAP = 64;
/** A level with more screens than this wraps onto several rows. */
const MAX_PER_ROW = 5;
const ROW_GAP = 20;
const PAD = 28;
const LOOP_GAP = 26;
const LOOP_STEP = 10;
/** Back edges fan out to at most this many lanes, then share the outermost one. */
const MAX_LOOP_LANES = 10;

export interface FlowNode {
  id: string;
  title: string;
  /** Distance from the nearest entry point; one level per distance. */
  depth: number;
  x: number;
  y: number;
  /** How people get here from outside the app, for entry points. */
  entryLabel?: string;
}

export interface FlowEdge {
  from: string;
  to: string;
  /**
   * `forward` goes down, `same` arcs between neighbours on one row, `back`
   * loops up the right-hand side.
   */
  direction: 'forward' | 'same' | 'back';
  path: string;
  /** Seen in the prototype but missing from the adapter's links. */
  undeclared?: boolean;
}

export interface FlowLayout {
  nodes: FlowNode[];
  edges: FlowEdge[];
  width: number;
  height: number;
}

/**
 * Top-down levels by distance from the nearest entry point (breadth-first
 * over links); screens no entry point reaches go on a last level. Each level
 * is centred, keeps tree order and wraps after MAX_PER_ROW screens.
 * `observed` adds moves seen in the prototype ("from->to") that the adapter
 * did not declare, flagged as undeclared.
 */
export function layoutFlow(manifest: Manifest, observed: ReadonlySet<string> = new Set()): FlowLayout {
  const screens = flattenScreens(manifest.tree);
  const byId = new Map(screens.map((s) => [s.id, s]));
  const roots = entryPoints(manifest);

  const depth = new Map<string, number>(roots.map((s) => [s.id, 0]));
  const queue = roots.map((s) => s.id);
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const link of byId.get(id)?.links ?? []) {
      if (!depth.has(link)) {
        depth.set(link, depth.get(id)! + 1);
        queue.push(link);
      }
    }
  }
  const unreachableLevel = Math.max(0, ...depth.values()) + 1;

  const levels = new Map<number, string[]>();
  for (const s of screens) {
    const d = depth.get(s.id) ?? unreachableLevel;
    levels.set(d, [...(levels.get(d) ?? []), s.id]);
  }
  const widest = Math.min(MAX_PER_ROW, Math.max(1, ...[...levels.values()].map((ids) => ids.length)));
  const rowWidth = (count: number) => count * NODE_W + (count - 1) * COL_GAP;
  const contentWidth = rowWidth(widest);

  const nodeById = new Map<string, FlowNode>();
  let y = PAD + 14;
  for (const d of [...levels.keys()].sort((a, b) => a - b)) {
    const ids = levels.get(d)!;
    for (let start = 0; start < ids.length; start += MAX_PER_ROW) {
      const row = ids.slice(start, start + MAX_PER_ROW);
      const left = PAD + (contentWidth - rowWidth(row.length)) / 2;
      row.forEach((id, i) => {
        const def = byId.get(id)!;
        nodeById.set(id, {
          id,
          title: def.title,
          depth: d,
          x: left + i * (NODE_W + COL_GAP),
          y,
          ...(def.entryPoint ? { entryLabel: def.entryPoint } : {}),
        });
      });
      y += NODE_H + ROW_GAP;
    }
    y += LEVEL_GAP - ROW_GAP;
  }
  const bottom = y - LEVEL_GAP;
  const nodes = screens.map((s) => nodeById.get(s.id)!);

  const rightEdge = PAD + contentWidth;
  let loops = 0;
  const route = (a: FlowNode, b: FlowNode): Omit<FlowEdge, 'from' | 'to'> => {
    if (b.y > a.y) {
      // Down, whether to a deeper level or to a later row of the same level.
      const x1 = a.x + NODE_W / 2;
      const y1 = a.y + NODE_H;
      const x2 = b.x + NODE_W / 2;
      const y2 = b.y;
      const mid = (y2 - y1) / 2;
      return { direction: 'forward', path: `M${x1},${y1} C${x1},${y1 + mid} ${x2},${y2 - mid} ${x2},${y2}` };
    }
    if (b.y === a.y) {
      const x1 = a.x + NODE_W / 2 + (b.x > a.x ? 20 : -20);
      const x2 = b.x + NODE_W / 2 + (b.x > a.x ? -20 : 20);
      const lift = 22 + Math.abs(b.x - a.x) / 12;
      return { direction: 'same', path: `M${x1},${a.y} C${x1},${a.y - lift} ${x2},${a.y - lift} ${x2},${a.y}` };
    }
    const out = rightEdge + LOOP_GAP + Math.min(loops, MAX_LOOP_LANES) * LOOP_STEP;
    loops += 1;
    const x1 = a.x + NODE_W;
    const y1 = a.y + NODE_H / 2 + 6;
    const x2 = b.x + NODE_W;
    const y2 = b.y + NODE_H / 2 - 6;
    return { direction: 'back', path: `M${x1},${y1} C${out},${y1} ${out},${y2} ${x2},${y2}` };
  };

  const edges: FlowEdge[] = [];
  for (const s of screens) {
    for (const link of s.links) edges.push({ from: s.id, to: link, ...route(nodeById.get(s.id)!, nodeById.get(link)!) });
  }
  for (const key of observed) {
    const [from, to] = key.split('->') as [string, string];
    const a = nodeById.get(from);
    const b = nodeById.get(to);
    if (a && b && !byId.get(from)!.links.includes(to)) edges.push({ from, to, ...route(a, b), undeclared: true });
  }

  return {
    nodes,
    edges,
    width: rightEdge + PAD + (loops > 0 ? LOOP_GAP + Math.min(loops, MAX_LOOP_LANES) * LOOP_STEP : 0),
    height: bottom + PAD,
  };
}
