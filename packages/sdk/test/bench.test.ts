import { describe, expect, it, vi } from 'vitest';
import { createBench, field, flattenScreens, type BenchConfig, type FieldMap, type ToPrototype, type ToWorkbench, type Transport } from '../src';

function fakeTransport() {
  const sent: ToWorkbench[] = [];
  let handler: ((m: ToPrototype) => void) | null = null;
  const transport: Transport = {
    post: (m) => sent.push(structuredClone(m)),
    listen: (h) => {
      handler = h;
      return () => (handler = null);
    },
  };
  return {
    transport,
    sent,
    send: (m: ToPrototype) => handler?.(m),
    last: () => sent[sent.length - 1],
  };
}

const global = {
  loggedIn: field.boolean('로그인'),
  cart: field.json<string[]>('장바구니', []),
} satisfies FieldMap;

function config(navigate?: (s: string) => void): BenchConfig<typeof global> {
  return {
    app: { name: 'Test' },
    entry: 'login',
    global,
    navigate,
    captureClicks: false,
    screens: [
      { id: 'login', title: '로그인', state: { email: field.text('이메일') }, links: ['home'] },
      {
        id: 'shop',
        title: '쇼핑',
        children: [
          { id: 'home', title: '홈', state: { loading: field.boolean('로딩') }, links: ['detail'] },
          {
            id: 'detail',
            title: '상세',
            state: { qty: field.number('수량', 1) },
            enterWith: { loggedIn: true, cart: ['a'] },
          },
        ],
      },
    ],
  };
}

describe('manifest', () => {
  it('builds a tree with groups and screen defaults', () => {
    const bench = createBench(config(), { transport: null });
    expect(bench.manifest.tree.map((n) => n.kind)).toEqual(['screen', 'group']);
    expect(bench.getSnapshot()).toEqual({
      screen: 'login',
      global: { loggedIn: false, cart: [] },
      screens: { login: { email: '' }, home: { loading: false }, detail: { qty: 1 } },
    });
  });

  it('marks the entry screen and declared external entry points', () => {
    const cfg = config();
    cfg.screens.push({ id: 'promo', title: '프로모션', entryPoint: '딥링크' }, { id: 'news', title: '소식', entryPoint: true });
    const screens = flattenScreens(createBench(cfg, { transport: null }).manifest.tree);
    const entry = Object.fromEntries(screens.map((s) => [s.id, s.entryPoint]));
    expect(entry).toEqual({ login: '앱 시작', home: undefined, detail: undefined, promo: '딥링크', news: '외부 진입' });
  });

  it('rejects links to undeclared screens', () => {
    const bad = config();
    bad.screens.push({ id: 'x', title: 'X', links: ['nope'] });
    expect(() => createBench(bad, { transport: null })).toThrow(/unknown screen "nope"/);
  });

  it('rejects enterWith keys that are not global values', () => {
    const bad = config();
    bad.screens.push({ id: 'x', title: 'X', enterWith: { nope: 1 } });
    expect(() => createBench(bad, { transport: null })).toThrow(/unknown global value "nope"/);
  });

  it('rejects duplicate ids and a missing entry', () => {
    const dup = config();
    dup.screens.push({ id: 'home', title: 'again' });
    expect(() => createBench(dup, { transport: null })).toThrow(/duplicate id "home"/);
    expect(() => createBench({ ...config(), entry: 'nope' }, { transport: null })).toThrow(/entry screen/);
  });
});

describe('talking to the workbench', () => {
  it('says hello on start and on connect', () => {
    const t = fakeTransport();
    const bench = createBench(config(), { transport: t.transport });
    bench.start();
    t.send({ type: 'connect' });
    expect(t.sent.map((m) => m.type)).toEqual(['hello', 'hello']);
  });

  it('reports in-app navigation and state changes with via "app"', () => {
    const t = fakeTransport();
    const navigate = vi.fn();
    const bench = createBench(config(navigate), { transport: t.transport });
    bench.start();

    bench.go('login');
    expect(navigate).toHaveBeenCalledWith('login');
    expect(t.last()).toMatchObject({ type: 'snapshot', cause: { kind: 'navigate', screen: 'login', from: null, via: 'app' } });

    bench.setScreenState('login', 'email', 'a@b.c');
    expect(t.last()).toMatchObject({ cause: { kind: 'state', scope: 'screen', key: 'email', via: 'app' } });

    bench.setGlobal('loggedIn', true);
    expect(t.last()).toMatchObject({ snapshot: { global: { loggedIn: true } }, cause: { scope: 'global', via: 'app' } });
  });

  it('ignores router reports for the screen that is already current', () => {
    const t = fakeTransport();
    const bench = createBench(config(), { transport: t.transport });
    bench.go('home');
    const count = t.sent.length;
    bench.reportScreen('home');
    expect(t.sent.length).toBe(count);
    bench.reportScreen('detail');
    expect(t.last()).toMatchObject({ cause: { kind: 'navigate', screen: 'detail', from: 'home' } });
  });

  it('applies workbench set commands and notifies subscribers', () => {
    const t = fakeTransport();
    const bench = createBench(config(), { transport: t.transport });
    bench.start();
    const listener = vi.fn();
    bench.subscribe(listener);

    t.send({ type: 'set', scope: 'screen', screen: 'home', key: 'loading', value: true });
    expect(bench.screenState('home')).toEqual({ loading: true });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(t.last()).toMatchObject({ cause: { kind: 'state', via: 'workbench' } });

    t.send({ type: 'set', scope: 'global', key: 'loggedIn', value: true });
    expect(bench.global('loggedIn')).toBe(true);
  });

  it('posts changes a listener makes after the change that triggered them', () => {
    const t = fakeTransport();
    const bench = createBench(config(), { transport: t.transport });
    bench.start();
    bench.go('detail');
    // An adapter that reacts to a logout by moving the app back to login.
    bench.subscribe(() => {
      if (!bench.global('loggedIn') && bench.getSnapshot().screen !== 'login') bench.go('login');
    });
    bench.setGlobal('loggedIn', true);
    t.send({ type: 'set', scope: 'global', key: 'loggedIn', value: false });

    const snapshots = t.sent.filter((m) => m.type === 'snapshot');
    expect(snapshots.slice(-2).map((m) => m.cause.kind)).toEqual(['state', 'navigate']);
    expect(t.last()).toMatchObject({ snapshot: { screen: 'login', global: { loggedIn: false } } });
  });

  it('skips changes that keep the same value', () => {
    const t = fakeTransport();
    const bench = createBench(config(), { transport: t.transport });
    bench.setGlobal('cart', []);
    bench.setScreenState('detail', 'qty', 1);
    expect(t.sent).toHaveLength(0);
  });

  it('jump resets the screen to defaults and applies enterWith', () => {
    const t = fakeTransport();
    const navigate = vi.fn();
    const bench = createBench(config(navigate), { transport: t.transport });
    bench.start();
    bench.setScreenState('detail', 'qty', 5);

    t.send({ type: 'jump', screen: 'detail' });

    expect(bench.getSnapshot()).toMatchObject({
      screen: 'detail',
      global: { loggedIn: true, cart: ['a'] },
      screens: { detail: { qty: 1 } },
    });
    expect(navigate).toHaveBeenLastCalledWith('detail');
    expect(t.last()).toMatchObject({ cause: { kind: 'navigate', via: 'workbench', jump: true } });
  });

  it('restore brings back an earlier snapshot and restart goes back to the entry', () => {
    const t = fakeTransport();
    const navigate = vi.fn();
    const bench = createBench(config(navigate), { transport: t.transport });
    bench.start();
    bench.go('home');
    bench.setScreenState('home', 'loading', true);
    const saved = structuredClone(bench.getSnapshot());
    bench.go('detail');
    bench.setGlobal('loggedIn', true);

    t.send({ type: 'restore', snapshot: saved });
    expect(bench.getSnapshot()).toEqual(saved);
    expect(navigate).toHaveBeenLastCalledWith('home');

    t.send({ type: 'restart' });
    expect(bench.getSnapshot().screen).toBe('login');
    expect(bench.screenState('home')).toEqual({ loading: false });
    expect(t.last()).toMatchObject({ cause: { kind: 'restart' } });
  });

  it('reset-screen puts one screen back to its defaults', () => {
    const t = fakeTransport();
    const bench = createBench(config(), { transport: t.transport });
    bench.start();
    bench.setScreenState('detail', 'qty', 3);
    bench.setGlobal('loggedIn', true);
    t.send({ type: 'reset-screen', screen: 'detail' });
    expect(bench.screenState('detail')).toEqual({ qty: 1 });
    expect(bench.global('loggedIn')).toBe(true);
  });

  it('records actions with the current screen', () => {
    const t = fakeTransport();
    const bench = createBench(config(), { transport: t.transport });
    bench.go('home');
    bench.action('담기');
    expect(t.last()).toEqual({ type: 'action', label: '담기', screen: 'home' });
  });

  it('works standalone without a transport', () => {
    const bench = createBench(config(), { transport: null });
    expect(bench.embedded).toBe(false);
    bench.start();
    bench.go('home');
    expect(bench.getSnapshot().screen).toBe('home');
  });
});

describe('adapter support', () => {
  it('passes the cause of each change to subscribers', () => {
    const bench = createBench(config(), { transport: fakeTransport().transport });
    const causes: string[] = [];
    bench.subscribe((cause) => causes.push(`${cause.kind}:${'via' in cause ? cause.via : '-'}`));
    bench.go('home');
    bench.setGlobal('loggedIn', true);
    bench.jump('detail');
    expect(causes).toEqual(['navigate:app', 'state:app', 'navigate:workbench']);
  });

  it('saves adapter state with every snapshot and on refresh', () => {
    const t = fakeTransport();
    let sheet = 'none';
    const bench = createBench({ ...config(), persist: { save: () => ({ sheet }), load: () => undefined } }, { transport: t.transport });
    bench.go('home');
    expect(t.last()).toMatchObject({ snapshot: { extra: { sheet: 'none' } } });
    sheet = 'open';
    bench.refresh();
    expect(t.last()).toEqual({ type: 'extra', extra: { sheet: 'open' } });
    expect(bench.getSnapshot().extra).toEqual({ sheet: 'open' });
  });

  it('hands saved state to persist.load on restore instead of navigating', () => {
    const t = fakeTransport();
    const navigate = vi.fn();
    const load = vi.fn();
    const bench = createBench({ ...config(navigate), persist: { save: () => 'now', load } }, { transport: t.transport });
    bench.start();
    t.send({ type: 'restore', snapshot: { screen: 'home', global: {}, screens: {}, extra: 'then' } });
    expect(load).toHaveBeenCalledWith('then', expect.objectContaining({ screen: 'home' }));
    expect(navigate).not.toHaveBeenCalled();
    expect(t.last()).toMatchObject({ snapshot: { extra: 'then' }, cause: { kind: 'restore' } });
  });

  it('reports a broken declaration to the workbench before throwing', () => {
    const t = fakeTransport();
    expect(() => createBench({ ...config(), entry: 'nope' }, { transport: t.transport })).toThrow();
    expect(t.sent).toEqual([{ type: 'error', message: expect.stringContaining('entry screen "nope"') }]);
  });

  it('lists declaration warnings: own, repeated links and unreachable screens', () => {
    const cfg = config();
    cfg.warnings = ['손으로 적은 경고'];
    cfg.screens.push({ id: 'island', title: '섬', links: ['login', 'login'] });
    const { warnings } = createBench(cfg, { transport: null }).manifest;
    expect(warnings[0]).toBe('손으로 적은 경고');
    expect(warnings.some((w) => w.includes('"island"') && w.includes('두 번'))).toBe(true);
    expect(warnings.some((w) => w.includes('닿을 수 없는') && w.includes('island'))).toBe(true);
  });

  it('sends runtime warnings, e.g. for undeclared values', () => {
    const t = fakeTransport();
    const bench = createBench(config(), { transport: t.transport });
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    bench.setScreenState('home', 'nope', 1);
    spy.mockRestore();
    expect(t.last()).toEqual({ type: 'warning', message: expect.stringContaining('"nope"') });
  });
});

describe('field states', () => {
  const reason = '로그인 상태에서만 쓸 수 있어요';
  const withStates = (): BenchConfig<typeof global> => ({
    ...config(),
    fieldStates: (s) => ({
      global: { cart: { disabled: !s.global.loggedIn && reason } },
      screens: { detail: { qty: { hidden: s.screens.home?.loading === true } } },
    }),
  });
  const setup = (cfg = withStates()) => {
    const t = fakeTransport();
    const bench = createBench(cfg, { transport: t.transport });
    bench.start();
    return { t, bench };
  };

  it('leaves the snapshot alone when the adapter does not use them', () => {
    const { t, bench } = setup(config());
    bench.go('home');
    expect(t.sent.every((m) => !('snapshot' in m) || !('fieldStates' in m.snapshot))).toBe(true);
    const count = t.sent.length;
    bench.refresh();
    expect(t.sent).toHaveLength(count);
  });

  it('sends them with hello and again after every change, keeping only fields that differ', () => {
    const { t, bench } = setup();
    expect(t.last()).toMatchObject({ type: 'hello', snapshot: { fieldStates: { global: { cart: { disabled: reason } } } } });
    bench.setGlobal('loggedIn', true);
    expect(bench.getSnapshot().fieldStates).toEqual({});
    bench.setScreenState('home', 'loading', true);
    expect(t.last()).toMatchObject({ type: 'snapshot', snapshot: { fieldStates: { screens: { detail: { qty: { hidden: true } } } } } });
  });

  it('ignores panel changes to disabled and hidden fields but not the prototype itself', () => {
    const { t, bench } = setup();
    bench.setScreenState('home', 'loading', true);
    const count = t.sent.length;
    t.send({ type: 'set', scope: 'global', key: 'cart', value: ['x'] });
    t.send({ type: 'set', scope: 'screen', screen: 'detail', key: 'qty', value: 9 });
    expect(t.sent).toHaveLength(count);
    expect(bench.global('cart')).toEqual([]);

    bench.setGlobal('cart', ['x']);
    bench.setScreenState('detail', 'qty', 9);
    expect(bench.global('cart')).toEqual(['x']);
    expect(bench.screenState('detail')).toEqual({ qty: 9 });

    t.send({ type: 'set', scope: 'global', key: 'loggedIn', value: true });
    t.send({ type: 'set', scope: 'global', key: 'cart', value: [] });
    expect(bench.global('cart')).toEqual([]);
  });

  it('works them out again on reset, jump, restore and restart', () => {
    const { t, bench } = setup();
    const guest = structuredClone(bench.getSnapshot());
    bench.setScreenState('detail', 'qty', 5);
    bench.setScreenState('home', 'loading', true);
    t.send({ type: 'reset-screen', screen: 'detail' });
    expect(bench.screenState('detail')).toEqual({ qty: 1 });
    t.send({ type: 'reset-screen', screen: 'home' });
    expect(bench.getSnapshot().fieldStates).toEqual({ global: { cart: { disabled: reason } } });

    t.send({ type: 'jump', screen: 'detail' });
    expect(bench.getSnapshot().fieldStates).toEqual({});

    // A stale map in the restored snapshot is not trusted.
    t.send({ type: 'restore', snapshot: { ...guest, fieldStates: { global: { loggedIn: { hidden: true } } } } });
    expect(bench.getSnapshot()).toEqual(guest);

    bench.setGlobal('loggedIn', true);
    t.send({ type: 'restart' });
    expect(bench.getSnapshot().fieldStates).toEqual({ global: { cart: { disabled: reason } } });
  });

  it('sends changes that come from outside the declared values on refresh, without a cause', () => {
    let busy = false;
    const { t, bench } = setup({ ...config(), fieldStates: () => ({ global: { cart: { disabled: busy } } }) });
    busy = true;
    bench.refresh();
    expect(t.last()).toEqual({ type: 'extra', fieldStates: { global: { cart: { disabled: true } } } });
    const count = t.sent.length;
    bench.refresh();
    expect(t.sent).toHaveLength(count);
    busy = false;
    bench.refresh();
    expect(t.last()).toEqual({ type: 'extra', fieldStates: {} });
  });

  it('sees the saved adapter state', () => {
    let sheet = 'none';
    const { bench } = setup({
      ...config(),
      persist: { save: () => ({ sheet }), load: () => {} },
      fieldStates: (s) => ({ global: { cart: { disabled: (s.extra as { sheet: string } | undefined)?.sheet === 'open' } } }),
    });
    sheet = 'open';
    bench.refresh();
    expect(bench.getSnapshot()).toMatchObject({ extra: { sheet: 'open' }, fieldStates: { global: { cart: { disabled: true } } } });
  });

  it('warns once about undeclared names and keeps fields enabled when the callback fails', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const typo = setup({ ...config(), fieldStates: () => ({ screens: { nope: {}, home: { lodaing: { disabled: true } } } }) });
    typo.bench.go('home');
    const warnings = typo.t.sent.flatMap((m) => (m.type === 'warning' ? [m.message] : []));
    expect(warnings).toHaveLength(2);
    expect(warnings.join()).toMatch(/nope.*lodaing/);

    const broken = setup({
      ...config(),
      fieldStates: () => {
        throw new Error('boom');
      },
    });
    broken.bench.go('home');
    expect(broken.bench.getSnapshot()).toMatchObject({ screen: 'home', fieldStates: {} });
    expect(broken.t.sent.filter((m) => m.type === 'warning')).toHaveLength(1);
    warn.mockRestore();
  });
});
