import { useCallback, useSyncExternalStore } from 'react';
import type { Bench } from './bench';
import type { FieldMap, FieldValue, Snapshot, Values } from './protocol';

/** The whole snapshot; re-renders on every change. */
export function useBenchSnapshot(bench: Bench<FieldMap>): Snapshot {
  return useSyncExternalStore(bench.subscribe, bench.getSnapshot, bench.getSnapshot);
}

/** The screen the SDK considers current. */
export function useCurrentScreen(bench: Bench<FieldMap>): string | null {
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

/** A screen's values and a setter for one of them. */
export function useScreenState<V extends Values>(
  bench: Bench<FieldMap>,
  screen: string,
): [V, <K extends keyof V & string>(key: K, value: V[K]) => void] {
  const state = useSyncExternalStore(
    bench.subscribe,
    () => bench.screenState<V>(screen),
    () => bench.screenState<V>(screen),
  );
  const set = useCallback(
    <K extends keyof V & string>(key: K, value: V[K]) => bench.setScreenState(screen, key, value),
    [bench, screen],
  );
  return [state, set];
}
