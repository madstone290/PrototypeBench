import type { HistoryEntry, KeptHistory } from './session';

/**
 * History per prototype address: kept in memory for reloads and switching
 * prototypes, and in localStorage for a workbench page refresh. Stored
 * entries drop the adapter's `extra` state to stay small, so after a page
 * refresh "go back" restores declared values only.
 */
const memory = new Map<string, KeptHistory>();
const MAX_STORED = 300;
const storageKey = (url: string) => `prototypebench.history:${url}`;
const timers = new Map<string, number>();

export function loadHistory(url: string): KeptHistory | undefined {
  const kept = memory.get(url);
  if (kept) return kept;
  try {
    const raw = localStorage.getItem(storageKey(url));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as KeptHistory;
    return Array.isArray(parsed.history) && typeof parsed.nextId === 'number' ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function saveHistory(url: string, kept: KeptHistory): void {
  memory.set(url, kept);
  window.clearTimeout(timers.get(url));
  timers.set(
    url,
    window.setTimeout(() => {
      const history = kept.history.slice(-MAX_STORED).map(stripExtra);
      try {
        localStorage.setItem(storageKey(url), JSON.stringify({ history, nextId: kept.nextId }));
      } catch {
        // Storage full or unavailable: the in-memory copy still covers reloads.
      }
    }, 500),
  );
}

export function forgetHistory(url: string): void {
  memory.delete(url);
  window.clearTimeout(timers.get(url));
  localStorage.removeItem(storageKey(url));
}

function stripExtra(entry: HistoryEntry): HistoryEntry {
  const { extra: _extra, ...snapshot } = entry.snapshot;
  return { ...entry, snapshot };
}
