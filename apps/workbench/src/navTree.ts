import { flattenScreens, type Manifest, type ManifestScreen } from '@prototypebench/sdk';

/**
 * The "move flow" tree: external entry points at the root, and under each
 * screen the screens it links to. A screen can show up in several places;
 * a node is identified by its path from the root.
 */

const SEP = '\u0000';

export function pathKey(path: readonly string[]): string {
  return path.join(SEP);
}

/** Entry screen first, then the other external entry points in tree order. */
export function entryPoints(manifest: Manifest): ManifestScreen[] {
  const screens = flattenScreens(manifest.tree).filter((s) => s.entryPoint !== undefined || s.id === manifest.entry);
  return screens.sort((a, b) => Number(b.id === manifest.entry) - Number(a.id === manifest.entry));
}

export interface TreeRow {
  key: string;
  id: string;
  /** 1 for roots. */
  level: number;
  parentKey: string | null;
  /** Has links that can be expanded (false for leaves and cycles). */
  expandable: boolean;
  expanded: boolean;
  /** The screen already appears higher up on this path. */
  cycle: boolean;
  posinset: number;
  setsize: number;
}

/** The rows currently visible, in display order. */
export function visibleRows(manifest: Manifest, expanded: ReadonlySet<string>): TreeRow[] {
  const byId = new Map(flattenScreens(manifest.tree).map((s) => [s.id, s]));
  const rows: TreeRow[] = [];

  const walk = (ids: string[], ancestors: string[], parentKey: string | null) => {
    ids.forEach((id, i) => {
      const path = [...ancestors, id];
      const key = pathKey(path);
      const cycle = ancestors.includes(id);
      const links = cycle ? [] : (byId.get(id)?.links ?? []);
      const expandable = links.length > 0;
      const isOpen = expandable && expanded.has(key);
      rows.push({ key, id, level: path.length, parentKey, expandable, expanded: isOpen, cycle, posinset: i + 1, setsize: ids.length });
      if (isOpen) walk(links, path, key);
    });
  };

  walk(
    entryPoints(manifest).map((s) => s.id),
    [],
    null,
  );
  return rows;
}

/**
 * The shortest path (as ids, root first) from any entry point to `target`,
 * or null when no entry point reaches it.
 */
export function shortestPath(manifest: Manifest, target: string): string[] | null {
  const byId = new Map(flattenScreens(manifest.tree).map((s) => [s.id, s]));
  const queue: string[][] = entryPoints(manifest).map((s) => [s.id]);
  const seen = new Set(queue.map((p) => p[0]!));
  while (queue.length > 0) {
    const path = queue.shift()!;
    const last = path[path.length - 1]!;
    if (last === target) return path;
    for (const link of byId.get(last)?.links ?? []) {
      if (!seen.has(link)) {
        seen.add(link);
        queue.push([...path, link]);
      }
    }
  }
  return null;
}

/** Keys to add to `expanded` so that a node for `target` becomes visible. */
export function revealKeys(manifest: Manifest, target: string): string[] {
  const path = shortestPath(manifest, target);
  if (!path) return [];
  return path.slice(0, -1).map((_, i) => pathKey(path.slice(0, i + 1)));
}

/** The screen ids along a node's path, root first. */
export function pathOf(key: string): string[] {
  return key.split(SEP);
}

/**
 * The tree path that stands for "where I am" after the prototype moved to
 * `current`, following the path actually walked: a move along a link extends
 * the active path, a move to a screen already on it goes back up to that
 * point, anything else (a jump, an unlinked move) falls back to the shortest
 * path from an entry point.
 */
export function nextActivePath(manifest: Manifest, active: readonly string[] | null, current: string): string[] | null {
  if (active && active.length > 0) {
    const onPath = active.indexOf(current);
    if (onPath >= 0) return active.slice(0, onPath + 1);
    const last = active[active.length - 1]!;
    const links = flattenScreens(manifest.tree).find((s) => s.id === last)?.links ?? [];
    if (links.includes(current)) return [...active, current];
  }
  return shortestPath(manifest, current);
}
