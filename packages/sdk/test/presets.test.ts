import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBench, field, flattenScreens, type BenchConfig, type Snapshot, type ToPrototype, type ToWorkbench } from '../src';

const globals = { account: field.select('계정', ['user', 'guest'], 'user'), offline: field.boolean('오프라인') };

function config(): BenchConfig<typeof globals> {
  return {
    app: { name: 'T' },
    entry: 'home',
    captureClicks: false,
    global: globals,
    screens: [
      { id: 'home', title: '홈', links: ['shelf', 'viewer'] },
      {
        id: 'shelf',
        title: '책장',
        state: {
          view: field.select('보기', ['grid', 'list'], 'grid'),
          list: field.select('목록', ['filled', 'empty'], 'filled'),
          tags: field.json<string[]>('태그', []),
        },
        presets: [
          { id: 'basic', label: '기본' },
          { id: 'empty', label: '빈 책장', state: { list: 'empty' } },
          { id: 'guest', label: '게스트', state: { list: 'empty', view: 'list' }, global: { account: 'guest' } },
          { id: 'tagged', label: '태그', state: { tags: ['a'] } },
        ],
      },
      {
        id: 'viewer',
        title: '뷰어',
        state: { controls: field.boolean('조작', true), panel: field.text('패널', 'open'), locked: field.boolean('잠금') },
      },
    ],
  };
}

function setup(cfg = config(), start = true) {
  const sent: ToWorkbench[] = [];
  let handler: (m: ToPrototype) => void = () => {};
  const bench = createBench(cfg, {
    transport: {
      post: (m) => sent.push(structuredClone(m)),
      listen: (h) => {
        handler = h;
        return () => (handler = () => {});
      },
    },
  });
  if (start) bench.start();
  return {
    bench,
    /** What one step sent, and nothing else. */
    step: (run: () => void) => {
      const from = sent.length;
      run();
      return sent.slice(from);
    },
    send: (m: ToPrototype) => handler(m),
    set: (key: string, value: unknown) => handler({ type: 'set', scope: 'screen', screen: 'shelf', key, value }),
    shelf: () => bench.screenState('shelf'),
  };
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
  vi.unstubAllGlobals();
});

describe('presets in the manifest', () => {
  const shelfOf = (cfg: BenchConfig<typeof globals>) => flattenScreens(createBench(cfg, { transport: null }).manifest.tree).find((s) => s.id === 'shelf')!;

  it('puts a select in front, ending with the reserved custom choice', () => {
    const { fields } = shelfOf(config());
    expect(Object.keys(fields)).toEqual(['preset', 'view', 'list', 'tags']);
    expect(fields.preset).toMatchObject({
      kind: 'select',
      label: '프리셋',
      default: 'basic',
      options: [
        { value: 'basic', label: '기본' },
        { value: 'empty', label: '빈 책장' },
        { value: 'guest', label: '게스트' },
        { value: 'tagged', label: '태그' },
        { value: '@custom', label: '직접 조합' },
      ],
    });
  });

  it('adds nothing without presets', () => {
    const cfg = config();
    cfg.screens[1] = { id: 'shelf', title: '책장', state: { view: field.text('보기') }, presets: [] };
    expect(Object.keys(shelfOf(cfg).fields)).toEqual(['view']);
  });

  it('starts the screen on a first preset that has values of its own', () => {
    const cfg = config();
    const shelf = cfg.screens[1] as { presets: unknown[] };
    shelf.presets = [{ id: 'list', label: '목록', state: { view: 'list' } }, { id: 'plain', label: '기본' }];
    expect(shelfOf(cfg).fields.view!.default).toBe('list');
    const { bench, shelf: values } = setup(cfg);
    expect(values()).toMatchObject({ preset: 'list', view: 'list' });
    // Other presets still build on the value the field declares.
    bench.applyPreset('shelf', 'plain');
    expect(values()).toMatchObject({ preset: 'plain', view: 'grid' });
  });

  it.each([
    ['a repeated id', [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }], /"shelf" has duplicate preset "a"/],
    ['an unknown value', [{ id: 'a', label: 'A', state: { nope: 1 } }], /preset "a" uses unknown value "nope"/],
    ['an unknown global value', [{ id: 'a', label: 'A', global: { nope: 1 } }], /preset "a" uses unknown global value "nope"/],
    ['the reserved id', [{ id: '@custom', label: 'A' }], /reserved/],
  ])('rejects %s', (_, presets, message) => {
    const cfg = config();
    (cfg.screens[1] as { presets: unknown }).presets = presets;
    expect(() => createBench(cfg, { transport: null })).toThrow(message);
  });

  it('rejects a value that takes the name of the preset field', () => {
    const cfg = config();
    (cfg.screens[1] as { state: object }).state = { preset: field.text('내 프리셋') };
    (cfg.screens[1] as { presets: unknown }).presets = [{ id: 'a', label: 'A' }];
    expect(() => createBench(cfg, { transport: null })).toThrow(/both presets and a value named "preset"/);
  });
});

describe('choosing a preset', () => {
  it('sets the screen and global values in one snapshot, from the panel and from code', () => {
    const { bench, set, step, shelf } = setup();
    bench.setScreenState('shelf', 'tags', ['x']);

    const sent = step(() => set('preset', 'guest'));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'snapshot', cause: { kind: 'state', scope: 'screen', screen: 'shelf', key: 'preset', value: 'guest', via: 'workbench' } });
    expect(shelf()).toEqual({ preset: 'guest', view: 'list', list: 'empty', tags: [] });
    expect(bench.global('account')).toBe('guest');

    expect(step(() => bench.applyPreset('shelf', 'basic'))).toMatchObject([{ cause: { key: 'preset', value: 'basic', via: 'app' } }]);
    expect(shelf()).toEqual({ preset: 'basic', view: 'grid', list: 'filled', tags: [] });
    // A preset without global values leaves them alone.
    expect(bench.global('account')).toBe('guest');
  });

  it('does not share the declared values with the state', () => {
    const { bench } = setup();
    bench.applyPreset('shelf', 'tagged');
    bench.screenState<{ tags: string[] }>('shelf').tags.push('b');
    bench.applyPreset('shelf', 'basic');
    bench.applyPreset('shelf', 'tagged');
    expect(bench.screenState('shelf').tags).toEqual(['a']);
  });

  it('ignores "@custom", warns about an unknown preset, and skips one that changes nothing', () => {
    const { bench, set, step } = setup();
    expect(step(() => set('preset', '@custom'))).toEqual([]);
    expect(step(() => bench.applyPreset('shelf', 'basic'))).toEqual([]);
    expect(step(() => bench.applyPreset('shelf', 'nope'))).toEqual([{ type: 'warning', message: expect.stringContaining('"nope"') }]);
  });

  it('respects a locked preset field in the panel only', () => {
    const { bench, set, step } = setup({ ...config(), fieldStates: () => ({ screens: { shelf: { preset: { disabled: true } } } }) });
    expect(step(() => set('preset', 'empty'))).toEqual([]);
    expect(step(() => bench.applyPreset('shelf', 'empty'))).toHaveLength(1);
  });
});

describe('following single values', () => {
  it('moves between a matching preset and "@custom" in the same snapshot', () => {
    const { bench, set, step, shelf } = setup();
    const one = step(() => set('view', 'list'));
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ cause: { key: 'view', value: 'list' }, snapshot: { screens: { shelf: { preset: '@custom', view: 'list' } } } });

    // The state of "guest", reached by hand: only the screen's own values decide.
    expect(step(() => bench.setScreenState('shelf', 'list', 'empty'))).toHaveLength(1);
    expect(shelf().preset).toBe('guest');
    expect(bench.global('account')).toBe('user');

    set('view', 'grid');
    expect(shelf().preset).toBe('empty');
    set('list', 'filled');
    expect(shelf().preset).toBe('basic');
    set('tags', ['a']);
    expect(shelf().preset).toBe('tagged');
  });

  it('tells presets with the same screen values apart by choice, then by global values', () => {
    const cfg = config();
    (cfg.screens[1] as { presets: unknown }).presets = [
      { id: 'member', label: '회원', global: { account: 'user' } },
      { id: 'visitor', label: '손님', global: { account: 'guest' } },
    ];
    const { bench, shelf } = setup(cfg);
    bench.applyPreset('shelf', 'visitor');
    expect(shelf().preset).toBe('visitor');
    bench.setScreenState('shelf', 'view', 'list');
    bench.setScreenState('shelf', 'view', 'grid');
    expect(shelf().preset).toBe('visitor');
    bench.applyPreset('shelf', 'member');
    expect([shelf().preset, bench.global('account')]).toEqual(['member', 'user']);
  });

  it('goes back to the first preset on reset, jump and restart', () => {
    const { bench, send, shelf } = setup();
    const basic = structuredClone(shelf());
    for (const message of [{ type: 'reset-screen', screen: 'shelf' }, { type: 'jump', screen: 'shelf' }, { type: 'restart' }] as const) {
      bench.applyPreset('shelf', 'empty');
      send(message);
      expect(shelf()).toEqual(basic);
    }
  });

  it('applies the global values of the first preset on a jump, like enterWith', () => {
    const cfg = config();
    (cfg.screens[1] as { presets: unknown }).presets = [{ id: 'guest', label: '게스트', global: { account: 'guest' } }];
    const { bench, send } = setup(cfg);
    send({ type: 'jump', screen: 'shelf' });
    expect(bench.global('account')).toBe('guest');
  });

  it('restores the preset, and works it out for a snapshot that has none', () => {
    const { bench, send, shelf } = setup();
    bench.applyPreset('shelf', 'guest');
    const saved = structuredClone(bench.getSnapshot());
    bench.applyPreset('shelf', 'basic');
    send({ type: 'restore', snapshot: saved });
    expect(bench.getSnapshot()).toEqual(saved);

    const old: Snapshot = { screen: 'shelf', global: {}, screens: { shelf: { view: 'grid', list: 'empty', tags: [] } } };
    send({ type: 'restore', snapshot: old });
    expect(shelf().preset).toBe('empty');
  });
});

describe('changing several values at once', () => {
  it('commits one snapshot and follows the presets', () => {
    const { bench, step, shelf } = setup();
    const sent = step(() => bench.setScreenStates('viewer', { controls: false, panel: 'closed', locked: true }));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'snapshot', cause: { kind: 'state', screen: 'viewer', key: 'controls', value: false, via: 'app' } });
    expect(bench.screenState('viewer')).toEqual({ controls: false, panel: 'closed', locked: true });

    expect(step(() => bench.setScreenStates('shelf', { view: 'list', list: 'empty' }))).toHaveLength(1);
    expect(shelf().preset).toBe('guest');
    bench.setScreenStates('shelf', { view: 'list', list: 'filled' });
    expect(shelf().preset).toBe('@custom');
  });

  it('names the first value that differs, and sends nothing when none does', () => {
    const { bench, step } = setup();
    expect(step(() => bench.setScreenStates('viewer', { controls: true, locked: true }))).toMatchObject([{ cause: { key: 'locked', value: true } }]);
    expect(step(() => bench.setScreenStates('viewer', { controls: true, locked: true }))).toEqual([]);
  });

  it('warns about undeclared values and applies the rest', () => {
    const { bench, step } = setup();
    const sent = step(() => bench.setScreenStates('viewer', { nope: 1, locked: true }));
    expect(sent.map((m) => m.type)).toEqual(['warning', 'snapshot']);
    expect(bench.screenState('viewer')).toEqual({ controls: true, panel: 'open', locked: true });
    expect(() => bench.setScreenStates('nope', {})).toThrow(/unknown screen/);
  });

  it('takes a whole state handed back without choosing its preset again', () => {
    const { bench, shelf } = setup();
    bench.applyPreset('shelf', 'guest');
    bench.setGlobal('account', 'user');
    bench.setScreenStates('shelf', { ...shelf(), tags: ['x'] });
    expect([shelf().preset, bench.global('account')]).toEqual(['@custom', 'user']);
  });
});

describe('going somewhere with values', () => {
  it('moves and sets preset, state and global values in one snapshot', () => {
    const navigate = vi.fn();
    const { bench, step, shelf } = setup({ ...config(), navigate });
    bench.go('home');
    const sent = step(() => bench.go('shelf', { preset: 'empty', state: { tags: ['x'] }, global: { offline: true } }));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      type: 'snapshot',
      cause: { kind: 'navigate', screen: 'shelf', from: 'home', via: 'app', jump: false },
      snapshot: { screen: 'shelf', global: { offline: true, account: 'user' }, screens: { shelf: { preset: '@custom', list: 'empty', tags: ['x'] } } },
    });
    expect(navigate).toHaveBeenLastCalledWith('shelf');

    bench.go('home');
    bench.go('shelf', { preset: 'guest' });
    expect([shelf().preset, bench.global('account')]).toEqual(['guest', 'guest']);
  });

  it('keeps the values already there when only some are given', () => {
    const { bench } = setup();
    bench.setScreenState('viewer', 'panel', 'closed');
    bench.go('viewer', { state: { locked: true } });
    expect(bench.screenState('viewer')).toEqual({ controls: true, panel: 'closed', locked: true });
  });

  it('is a change of state on the current screen, without navigating again', () => {
    const navigate = vi.fn();
    const { bench, step } = setup({ ...config(), navigate });
    bench.go('shelf');
    navigate.mockClear();
    expect(step(() => bench.go('shelf', { preset: 'empty' }))).toMatchObject([{ cause: { kind: 'state', key: 'preset', value: 'empty' } }]);
    expect(step(() => bench.go('shelf', { global: { offline: true } }))).toMatchObject([{ cause: { kind: 'state', scope: 'global', key: 'offline', value: true } }]);
    expect(step(() => bench.go('shelf', { preset: 'empty' }))).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('still moves when the preset is unknown', () => {
    const { bench, step } = setup();
    expect(step(() => bench.go('shelf', { preset: 'nope' })).map((m) => m.type)).toEqual(['warning', 'snapshot']);
    expect(bench.getSnapshot().screen).toBe('shelf');
  });
});

describe('the screen to start on', () => {
  it('is the entry when the SDK keeps track of it, and unknown with a router', () => {
    expect(setup().bench.getSnapshot().screen).toBe('home');
    expect(setup({ ...config(), navigate: () => {} }).bench.getSnapshot().screen).toBeNull();
  });
});

describe('resizing', () => {
  function atWidth(extra: Partial<BenchConfig<typeof globals>> = {}) {
    const win = Object.assign(new EventTarget(), { innerWidth: 390 });
    vi.stubGlobal('window', win);
    const fieldStates = vi.fn(() => ({ screens: { shelf: { view: { hidden: win.innerWidth < 760 } } } }));
    const tools = setup({ ...config(), fieldStates, ...extra }, false);
    const resize = (width: number) =>
      tools.step(() => {
        win.innerWidth = width;
        win.dispatchEvent(new Event('resize'));
      });
    return { ...tools, resize, fieldStates };
  }

  it('sends the field states only when they come out different', () => {
    const { bench, resize } = atWidth();
    bench.start();
    expect(resize(500)).toEqual([]);
    expect(resize(1280)).toEqual([{ type: 'extra', fieldStates: {} }]);
    expect(resize(1024)).toEqual([]);
    expect(resize(390)).toEqual([{ type: 'extra', fieldStates: { screens: { shelf: { view: { hidden: true } } } } }]);
  });

  it('does not save the adapter state again', () => {
    const save = vi.fn(() => 'big');
    const { bench, resize } = atWidth({ persist: { save, load: () => {} } });
    bench.start();
    expect(resize(500)).toEqual([]);
    expect(resize(1280)).toEqual([{ type: 'extra', fieldStates: {} }]);
    expect(save).not.toHaveBeenCalled();
  });

  it('listens only between start and stop, and only when asked to', () => {
    const running = atWidth();
    expect(running.resize(1280)).toEqual([]);
    running.bench.start();
    running.bench.stop();
    running.fieldStates.mockClear();
    expect(running.resize(390)).toEqual([]);
    expect(running.fieldStates).not.toHaveBeenCalled();

    const off = atWidth({ refreshOnResize: false });
    off.bench.start();
    expect(off.resize(1280)).toEqual([]);
  });
});
