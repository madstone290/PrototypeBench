import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { createBench, field, type Bench, type FieldMap } from '../src';
import { useBenchSnapshot, useCurrentScreen, useGlobal, useScreenState } from '../src/react';

const bench = createBench(
  {
    app: { name: 'T' },
    entry: 'quiz',
    global: { loggedIn: field.boolean('로그인'), size: field.select('크기', ['S', 'M'], 'M'), cart: field.json<string[]>('장바구니', []) },
    screens: [{ id: 'quiz', title: '퀴즈', state: { view: field.text('보기', 'list'), hide: field.boolean('숨김') } }],
    fieldStates: (s) => ({ global: { cart: { disabled: !s.global.loggedIn } } }),
  },
  { transport: null },
);

/** Run a hook the way a component would. */
function render<T>(hook: () => T): T {
  let result!: T;
  const Probe = () => {
    result = hook();
    return null;
  };
  renderToStaticMarkup(createElement(Probe));
  return result;
}

// Typechecked only: `npm run typecheck` covers this file. A component that takes
// any bench does not know its global values.
function useAnyBench<G extends FieldMap>(any: Bench<G>) {
  useBenchSnapshot(any);
  useCurrentScreen(any);
  useScreenState(any, 'quiz');
  useScreenState<{ view: string }, G>(any, 'quiz');
  return useScreenState<{ view: string }>(any, 'quiz');
}

describe('react hooks with a typed bench', () => {
  it('reads the snapshot and the current screen', () => {
    expect(render(() => useBenchSnapshot(bench))).toBe(bench.getSnapshot());
    expect(render(() => useCurrentScreen(bench))).toBe('quiz');
    const [size] = render(() => useGlobal(bench, 'size'));
    expectTypeOf(size).toEqualTypeOf<'S' | 'M'>();
    expect(size).toBe('M');
  });

  it('reads a screen and changes one or several of its values', () => {
    const [state, set, { patch }] = render(() => useScreenState<{ view: string; hide: boolean }>(bench, 'quiz'));
    expectTypeOf(state).toEqualTypeOf<{ view: string; hide: boolean }>();
    expect(state).toEqual({ view: 'list', hide: false });
    set('hide', true);
    patch({ view: 'card', hide: false });
    expect(render(() => useAnyBench(bench))[0]).toEqual({ view: 'card', hide: false });
    // @ts-expect-error the value has to fit the key
    expect(() => set('hide', 'yes')).not.toThrow();
  });
});
