import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { Bench } from './bench';
import type { FieldMap, FieldValue, Snapshot, Values } from './protocol';

/** The whole snapshot; re-renders on every change. */
export function useBenchSnapshot<G extends FieldMap>(bench: Bench<G>): Snapshot {
  return useSyncExternalStore(bench.subscribe, bench.getSnapshot, bench.getSnapshot);
}

/** The screen the SDK considers current. */
export function useCurrentScreen<G extends FieldMap>(bench: Bench<G>): string | null {
  return useBenchSnapshot(bench).screen;
}

/** One global value and its setter. */
export function useGlobal<G extends FieldMap, K extends keyof G & string>(
  bench: Bench<G>,
  key: K,
): [FieldValue<G[K]>, (value: FieldValue<G[K]>) => void] {
  const value = useSyncExternalStore(
    bench.subscribe,
    () => bench.global(key),
    () => bench.global(key),
  );
  const set = useCallback((next: FieldValue<G[K]>) => bench.setGlobal(key, next), [bench, key]);
  return [value, set];
}

export interface ScreenActions<V extends Values> {
  /** Change several values as one step. */
  patch: (values: Partial<V>) => void;
  applyPreset: (preset: string) => void;
}

/**
 * A screen's values, a setter for one of them, and ways to change several at
 * once: `const [state, set, { patch, applyPreset }] = useScreenState<V>(bench, 'home')`.
 */
// `any`, so that naming only `V` still accepts a bench with its own global values.
export function useScreenState<V extends Values, G extends FieldMap = any>(
  bench: Bench<G>,
  screen: string,
): [V, <K extends keyof V & string>(key: K, value: V[K]) => void, ScreenActions<V>] {
  const state = useSyncExternalStore(
    bench.subscribe,
    () => bench.screenState<V>(screen),
    () => bench.screenState<V>(screen),
  );
  const set = useCallback(
    <K extends keyof V & string>(key: K, value: V[K]) => bench.setScreenState(screen, key, value),
    [bench, screen],
  );
  const actions = useMemo<ScreenActions<V>>(
    () => ({
      patch: (values) => bench.setScreenStates(screen, values),
      applyPreset: (preset) => bench.applyPreset(screen, preset),
    }),
    [bench, screen],
  );
  return [state, set, actions];
}
