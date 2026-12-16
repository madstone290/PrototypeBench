/** A prototype that connected before. */
export interface RecentPrototype {
  url: string;
  /** The name its adapter gave; missing for entries saved before names were kept. */
  name?: string;
}

const MAX_RECENT = 6;

/** Read the stored list; older versions stored plain addresses. */
export function parseRecent(raw: string | null): RecentPrototype[] {
  try {
    const list = JSON.parse(raw ?? '[]') as unknown;
    if (!Array.isArray(list)) return [];
    return list.flatMap((item: unknown): RecentPrototype[] => {
      if (typeof item === 'string') return [{ url: item }];
      const { url, name } = (item ?? {}) as { url?: unknown; name?: unknown };
      if (typeof url !== 'string') return [];
      return [typeof name === 'string' ? { url, name } : { url }];
    });
  } catch {
    return [];
  }
}

/** Put a prototype that just connected first. */
export function addRecent(list: RecentPrototype[], entry: RecentPrototype): RecentPrototype[] {
  return [entry, ...list.filter((r) => r.url !== entry.url)].slice(0, MAX_RECENT);
}

export function removeRecent(list: RecentPrototype[], url: string): RecentPrototype[] {
  return list.filter((r) => r.url !== url);
}

/** How long a removed entry can be taken back. */
export const UNDO_MS = 5000;

/** Holds removals back for a moment so they can be undone. */
export function createRemovals({ onChange, onForget }: { onChange: (pending: string[]) => void; onForget: (url: string) => void }) {
  const pending = new Map<string, ReturnType<typeof setTimeout>>();
  const drop = (url: string): boolean => {
    clearTimeout(pending.get(url));
    if (!pending.delete(url)) return false;
    onChange([...pending.keys()]);
    return true;
  };
  const finish = (url: string) => {
    if (!pending.has(url)) return;
    // Told first, while the undo is still on screen: it may hold the focus.
    onForget(url);
    drop(url);
  };
  return {
    remove: (url: string) => {
      clearTimeout(pending.get(url));
      pending.set(url, setTimeout(() => finish(url), UNDO_MS));
      onChange([...pending.keys()]);
    },
    undo: (url: string): void => void drop(url),
    /** Stop waiting: remove everything that is pending now. */
    flush: () => [...pending.keys()].forEach(finish),
  };
}

/**
 * Complete an address typed without its scheme, so `localhost:5173` works,
 * and turn a Windows path (quoted, as Explorer copies it) into an address.
 */
export function normalizeAddress(typed: string): string {
  const text = typed.trim().replace(/^"(.*)"$/, '$1');
  if (/^[a-z]:[\\/]/i.test(text)) {
    return `file:///${text.replace(/\\/g, '/').split('/').map((part, i) => (i === 0 ? part : encodeURIComponent(part))).join('/')}`;
  }
  // An empty field, or a path on the workbench's own server.
  if (text === '' || text.startsWith('/')) return text;
  try {
    return new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `http://${text}`).href;
  } catch {
    return text;
  }
}

/** The part of an address that tells prototypes apart. */
export function shortAddress(url: string): string {
  if (url.startsWith('file:')) {
    const name = url.slice(url.lastIndexOf('/') + 1);
    try {
      return decodeURIComponent(name);
    } catch {
      return name;
    }
  }
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}
