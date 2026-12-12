import { describe, expect, it } from 'vitest';
import { createBench, field, type Manifest, type Snapshot } from '@prototypebench/sdk';
import { initialSession, MERGE_WINDOW_MS, reduceSession, traversedLinks, visitedScreens, type Session } from './session';
import { layoutFlow } from './flowLayout';

const manifest: Manifest = createBench(
  {
    app: { name: 'T' },
    entry: 'a',
    global: { on: field.boolean('on') },
    screens: [
      { id: 'a', title: 'A', state: { text: field.text('t') }, links: ['b'] },
      { id: 'g', title: 'G', children: [{ id: 'b', title: 'B', links: ['a', 'c'] }, { id: 'c', title: 'C' }] },
      { id: 'lonely', title: 'L' },
    ],
  },
  { transport: null },
).manifest;

const snap = (screen: string | null, text = ''): Snapshot => ({ screen, global: { on: false }, screens: { a: { text }, b: {}, c: {}, lonely: {} } });

function connected(): Session {
  return reduceSession(initialSession(), { type: 'message', time: 0, message: { type: 'hello', manifest, snapshot: snap(null) } });
}

describe('session', () => {
  it('connects on hello and starts history with a connect entry', () => {
    const s = connected();
    expect(s.status).toBe('connected');
    expect(s.history.map((h) => h.event.kind)).toEqual(['connect']);
  });

  it('ignores the duplicate hello but records a real reload', () => {
    let s = connected();
    s = reduceSession(s, { type: 'message', time: 1, message: { type: 'hello', manifest, snapshot: snap(null) } });
    expect(s.history).toHaveLength(1);
    s = reduceSession(s, { type: 'message', time: 2, message: { type: 'hello', manifest, snapshot: snap('a') } });
    expect(s.history.map((h) => h.event.kind)).toEqual(['connect', 'reload']);
  });

  it('merges keystrokes on the same field within the merge window', () => {
    let s = connected();
    const type = (text: string, time: number) =>
      (s = reduceSession(s, {
        type: 'message',
        time,
        message: { type: 'snapshot', snapshot: snap('a', text), cause: { kind: 'state', scope: 'screen', screen: 'a', key: 'text', value: text, via: 'app' } },
      }));
    type('h', 100);
    type('hi', 200);
    expect(s.history).toHaveLength(2);
    expect(s.history[1]!.snapshot.screens.a!.text).toBe('hi');
    type('hi!', 200 + MERGE_WINDOW_MS + 1);
    expect(s.history).toHaveLength(3);
  });

  it('records actions against the current snapshot and tracks visits and links', () => {
    let s = connected();
    const nav = (screen: string, from: string | null, jump: boolean, time: number) =>
      (s = reduceSession(s, {
        type: 'message',
        time,
        message: { type: 'snapshot', snapshot: snap(screen), cause: { kind: 'navigate', screen, from, via: jump ? 'workbench' : 'app', jump } },
      }));
    nav('a', null, false, 1);
    s = reduceSession(s, { type: 'message', time: 2, message: { type: 'action', label: '다음', screen: 'a' } });
    nav('b', 'a', false, 3);
    nav('c', 'b', true, 4);
    expect(s.history.map((h) => h.event.kind)).toEqual(['connect', 'navigate', 'action', 'navigate', 'navigate']);
    expect([...visitedScreens(s)].sort()).toEqual(['a', 'b', 'c']);
    expect([...traversedLinks(s)]).toEqual(['a->b']);
  });

  it('times out only while loading', () => {
    expect(reduceSession(initialSession(), { type: 'timeout' }).status).toBe('timeout');
    expect(reduceSession(connected(), { type: 'timeout' }).status).toBe('connected');
  });
});

describe('flow layout', () => {
  it('places screens on levels by distance from the entry', () => {
    const { nodes, edges } = layoutFlow(manifest);
    const depth = Object.fromEntries(nodes.map((n) => [n.id, n.depth]));
    expect(depth).toEqual({ a: 0, b: 1, c: 2, lonely: 3 });
    expect(edges.map((e) => `${e.from}->${e.to}:${e.direction}`)).toEqual(['a->b:forward', 'b->a:back', 'b->c:forward']);
  });
});
