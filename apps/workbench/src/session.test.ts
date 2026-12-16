import { describe, expect, it } from 'vitest';
import { createBench, field, type Manifest, type Snapshot } from '@prototypebench/sdk';
import { initialSession, linksWithObserved, MERGE_WINDOW_MS, reduceSession, traversedLinks, undeclaredLinks, visitedScreens, type Session } from './session';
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

  it('has no connection without an address, and starts over when one is given', () => {
    const idle = reduceSession(connected(), { type: 'load', owner: '' });
    expect([idle.status, idle.manifest, idle.history]).toEqual(['idle', null, []]);
    expect(reduceSession(idle, { type: 'timeout' }).status).toBe('idle');
    expect(reduceSession(idle, { type: 'load', owner: 'http://a/' }).status).toBe('loading');
  });

  it('ignores the duplicate hello but records a real reload', () => {
    let s = connected();
    s = reduceSession(s, { type: 'message', time: 1, message: { type: 'hello', manifest, snapshot: snap(null) } });
    expect(s.history).toHaveLength(1);
    s = reduceSession(s, { type: 'message', time: 2, message: { type: 'hello', manifest, snapshot: snap('a') } });
    expect(s.history.map((h) => h.event.kind)).toEqual(['connect', 'reload']);
  });

  it('records the reload button as a reload, not a new connection', () => {
    const before = connected();
    const keep = { history: before.history, nextId: before.nextId };
    const hello = { type: 'message', time: 1, message: { type: 'hello', manifest, snapshot: snap(null) } } as const;
    const reloaded = reduceSession(reduceSession(before, { type: 'load', owner: 'x', keep, reload: true }), hello);
    expect(reloaded.history.map((h) => h.event.kind)).toEqual(['connect', 'reload']);
    const reconnected = reduceSession(reduceSession(reloaded, { type: 'load', owner: 'x', keep }), hello);
    expect(reconnected.history.map((h) => h.event.kind)).toEqual(['connect', 'connect']);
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

describe('session after the usability review', () => {
  const nav = (s: Session, screen: string, from: string | null, time: number, via: 'app' | 'workbench' = 'app') =>
    reduceSession(s, { type: 'message', time, message: { type: 'snapshot', snapshot: snap(screen), cause: { kind: 'navigate', screen, from, via, jump: via === 'workbench' } } });

  it('records a reload when the adapter declaration changed even if the state did not', () => {
    let s = connected();
    const changed = { ...manifest, app: { name: 'T2' } };
    s = reduceSession(s, { type: 'message', time: 1, message: { type: 'hello', manifest: changed, snapshot: snap(null) } });
    expect(s.history.map((h) => h.event.kind)).toEqual(['connect', 'reload']);
    expect(s.manifest?.app.name).toBe('T2');
  });

  it('folds a value the prototype sets right after moving into that move', () => {
    let s = nav(connected(), 'a', null, 100);
    s = reduceSession(s, {
      type: 'message',
      time: 300,
      message: { type: 'snapshot', snapshot: snap('a', 'arrived'), cause: { kind: 'state', scope: 'screen', screen: 'a', key: 'text', value: 'arrived', via: 'app' } },
    });
    expect(s.history.map((h) => h.event.kind)).toEqual(['connect', 'navigate']);
    expect(s.history[1]!.snapshot.screens.a!.text).toBe('arrived');
  });

  it('labels a restore with the entry it went back to', () => {
    let s = nav(connected(), 'a', null, 100);
    s = nav(s, 'b', 'a', 200);
    const target = s.history[1]!;
    s = reduceSession(s, { type: 'restore-request', entry: target });
    s = reduceSession(s, { type: 'message', time: 300, message: { type: 'snapshot', snapshot: snap('a'), cause: { kind: 'restore' } } });
    expect(s.history[3]!.event).toEqual({ kind: 'restore', target: { id: target.id, time: 100, screen: 'a' } });
    expect(s.pendingRestore).toBeNull();
  });

  it('puts adapter-only changes on the latest entry', () => {
    let s = nav(connected(), 'a', null, 100);
    s = reduceSession(s, { type: 'message', time: 150, message: { type: 'extra', extra: { sheet: 'open' } } });
    expect(s.history[1]!.snapshot.extra).toEqual({ sheet: 'open' });
    expect(s.snapshot?.extra).toEqual({ sheet: 'open' });
  });

  it('keeps warnings once and stops on an adapter error', () => {
    let s = connected();
    for (let i = 0; i < 2; i++) s = reduceSession(s, { type: 'message', time: i, message: { type: 'warning', message: 'w' } });
    expect(s.runtimeWarnings).toEqual(['w']);
    s = reduceSession(initialSession(), { type: 'message', time: 0, message: { type: 'error', message: 'bad entry' } });
    expect([s.status, s.error]).toEqual(['error', 'bad entry']);
  });

  it('carries kept history over a reconnect', () => {
    let s = nav(connected(), 'a', null, 100);
    s = reduceSession(s, { type: 'load', owner: 'u', keep: { history: s.history, nextId: s.nextId } });
    s = reduceSession(s, { type: 'message', time: 500, message: { type: 'hello', manifest, snapshot: snap(null) } });
    expect(s.history.map((h) => h.event.kind)).toEqual(['connect', 'navigate', 'connect']);
    expect(new Set(s.history.map((h) => h.id)).size).toBe(3);
  });

  it('finds moves the adapter did not declare and merges them into its links', () => {
    let s = nav(connected(), 'a', null, 100);
    s = nav(s, 'b', 'a', 200);
    s = nav(s, 'lonely', 'b', 300);
    expect([...undeclaredLinks(s)]).toEqual(['b->lonely']);
    expect(linksWithObserved(manifest, undeclaredLinks(s)).b).toEqual(['a', 'c', 'lonely']);
  });
});

describe('flow layout after the usability review', () => {
  // entry a links to six screens, so level 1 wraps onto two rows; p is a second entry point.
  const wide: Manifest = createBench(
    {
      app: { name: 'W' },
      entry: 'a',
      screens: [
        { id: 'a', title: 'A', links: ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'] },
        { id: 'b1', title: 'B1', links: ['b6'] },
        { id: 'b2', title: 'B2' },
        { id: 'b3', title: 'B3' },
        { id: 'b4', title: 'B4' },
        { id: 'b5', title: 'B5' },
        { id: 'b6', title: 'B6', links: ['b1'] },
        { id: 'p', title: 'P', entryPoint: '푸시', links: ['b2'] },
      ],
    },
    { transport: null },
  ).manifest;

  it('starts levels from every entry point and labels them', () => {
    const { nodes } = layoutFlow(wide);
    const p = nodes.find((n) => n.id === 'p')!;
    expect(p.depth).toBe(0);
    expect(p.entryLabel).toBe('푸시');
  });

  it('routes links between rows of one level up or down instead of arcing at the wrong height', () => {
    const { edges, nodes } = layoutFlow(wide);
    const y = (id: string) => nodes.find((n) => n.id === id)!.y;
    expect(y('b6')).toBeGreaterThan(y('b1'));
    const dir = (from: string, to: string) => edges.find((e) => e.from === from && e.to === to)!.direction;
    expect(dir('b1', 'b6')).toBe('forward');
    expect(dir('b6', 'b1')).toBe('back');
  });

  it('adds observed moves the adapter did not declare', () => {
    const { edges } = layoutFlow(wide, new Set(['b3->b4', 'a->b1']));
    expect(edges.filter((e) => e.undeclared).map((e) => `${e.from}->${e.to}`)).toEqual(['b3->b4']);
  });
});

describe('click entries', () => {
  it('restore to what the click did, not to the moment it was pressed', () => {
    let s = connected();
    s = reduceSession(s, { type: 'message', time: 1000, message: { type: 'action', label: '시작하기', screen: null } });
    s = reduceSession(s, { type: 'message', time: 1100, message: { type: 'extra', extra: { sheet: 'login' } } });
    expect(s.history[1]!.snapshot.extra).toEqual({ sheet: 'login' });
    // Once something else is recorded, much later changes do not rewrite the click.
    s = reduceSession(s, {
      type: 'message',
      time: 5000,
      message: { type: 'snapshot', snapshot: { ...snap('b'), extra: { sheet: 'none' } }, cause: { kind: 'navigate', screen: 'b', from: 'a', via: 'app', jump: false } },
    });
    expect(s.history[1]!.snapshot.extra).toEqual({ sheet: 'login' });
  });
});

describe('field states in a session', () => {
  const off = { global: { on: { disabled: '이유' } } };
  const kinds = (s: Session) => s.history.map((h) => h.event.kind);

  it('takes them over from a repeated hello without logging a reload', () => {
    const hello = (snapshot: Snapshot) => ({ type: 'message', time: 1, message: { type: 'hello', manifest, snapshot } }) as const;
    let s = reduceSession(connected(), hello({ ...snap(null), fieldStates: off }));
    expect(kinds(s)).toEqual(['connect']);
    expect(s.snapshot?.fieldStates).toEqual(off);
    s = reduceSession(s, hello(snap(null)));
    expect(kinds(s)).toEqual(['connect']);
    expect(s.snapshot?.fieldStates).toBeUndefined();
  });

  it('logs nothing for a snapshot that only changes them', () => {
    const cause = { kind: 'state', scope: 'global', key: 'on', value: false, via: 'app' } as const;
    const s = reduceSession(connected(), { type: 'message', time: 5000, message: { type: 'snapshot', snapshot: { ...snap(null), fieldStates: off }, cause } });
    expect(kinds(s)).toEqual(['connect']);
    expect(s.snapshot?.fieldStates).toEqual(off);
  });

  it('logs one entry for a value change that also changes them', () => {
    const cause = { kind: 'state', scope: 'global', key: 'on', value: true, via: 'workbench' } as const;
    const s = reduceSession(connected(), {
      type: 'message',
      time: 5000,
      message: { type: 'snapshot', snapshot: { ...snap(null), global: { on: true }, fieldStates: off }, cause },
    });
    expect(kinds(s)).toEqual(['connect', 'state']);
  });

  it('updates them from an extra message and leaves the adapter state as it was', () => {
    let s = reduceSession(connected(), { type: 'message', time: 1, message: { type: 'extra', extra: { sheet: 'open' } } });
    s = reduceSession(s, { type: 'message', time: 2, message: { type: 'extra', fieldStates: off } });
    expect(s.snapshot).toMatchObject({ extra: { sheet: 'open' }, fieldStates: off });
    s = reduceSession(s, { type: 'message', time: 3, message: { type: 'extra', extra: { sheet: 'none' } } });
    expect(s.snapshot).toMatchObject({ extra: { sheet: 'none' }, fieldStates: off });
    s = reduceSession(s, { type: 'message', time: 4, message: { type: 'extra', fieldStates: {} } });
    expect(s.snapshot?.fieldStates).toEqual({});
    expect(kinds(s)).toEqual(['connect']);
  });
});
