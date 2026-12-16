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

/** The part of an address that tells prototypes apart. */
export function shortAddress(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}
