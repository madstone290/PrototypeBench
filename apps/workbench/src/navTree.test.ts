import { describe, expect, it } from 'vitest';
import { createBench, type Manifest } from '@prototypebench/sdk';
import { entryPoints, nextActivePath, pathKey, pathOf, revealKeys, shortestPath, visibleRows } from './navTree';

// login → home → (detail, cart);  detail → cart;  cart → home (cycle);  push → cart;  orphan
const manifest: Manifest = createBench(
  {
    app: { name: 'T' },
    entry: 'login',
    screens: [
      { id: 'login', title: '로그인', links: ['home'] },
      {
        id: 'g',
        title: '그룹',
        children: [
          { id: 'home', title: '홈', links: ['detail', 'cart'] },
          { id: 'detail', title: '상세', links: ['cart'] },
          { id: 'cart', title: '장바구니', links: ['home'] },
        ],
      },
      { id: 'push', title: '알림', entryPoint: '푸시 알림', links: ['cart'] },
      { id: 'orphan', title: '고아' },
    ],
  },
  { transport: null },
).manifest;

const ids = (rows: ReturnType<typeof visibleRows>) => rows.map((r) => `${'  '.repeat(r.level - 1)}${r.id}${r.cycle ? '*' : ''}`);

describe('move flow tree', () => {
  it('puts the entry screen first among the roots', () => {
    expect(entryPoints(manifest).map((s) => s.id)).toEqual(['login', 'push']);
  });

  it('shows only roots when nothing is expanded', () => {
    const rows = visibleRows(manifest, new Set());
    expect(ids(rows)).toEqual(['login', 'push']);
    expect(rows.map((r) => r.expandable)).toEqual([true, true]);
  });

  it('expands by path, so the same screen can appear under several parents', () => {
    const expanded = new Set([pathKey(['login']), pathKey(['login', 'home']), pathKey(['push'])]);
    expect(ids(visibleRows(manifest, expanded))).toEqual(['login', '  home', '    detail', '    cart', 'push', '  cart']);
  });

  it('marks a screen that is already on the path as a cycle and does not expand it', () => {
    const expanded = new Set(['login', 'login>home', 'login>home>cart'].map((k) => pathKey(k.split('>'))));
    const rows = visibleRows(manifest, expanded);
    expect(ids(rows)).toEqual(['login', '  home', '    detail', '    cart', '      home*', 'push']);
    const loop = rows.find((r) => r.cycle)!;
    expect(loop.expandable).toBe(false);
    expect(loop.parentKey).toBe(pathKey(['login', 'home', 'cart']));
  });

  it('reports position within siblings for assistive tech', () => {
    const rows = visibleRows(manifest, new Set([pathKey(['login']), pathKey(['login', 'home'])]));
    const detail = rows.find((r) => r.id === 'detail')!;
    expect([detail.posinset, detail.setsize, detail.level]).toEqual([1, 2, 3]);
  });

  it('finds the shortest path from any entry point and the keys to reveal it', () => {
    expect(shortestPath(manifest, 'cart')).toEqual(['push', 'cart']);
    expect(shortestPath(manifest, 'detail')).toEqual(['login', 'home', 'detail']);
    expect(shortestPath(manifest, 'orphan')).toBeNull();
    expect(revealKeys(manifest, 'detail')).toEqual([pathKey(['login']), pathKey(['login', 'home'])]);
    expect(revealKeys(manifest, 'login')).toEqual([]);
  });
});

describe('active path', () => {
  it('extends along links, goes back up for screens on the path, else takes the shortest path', () => {
    expect(nextActivePath(manifest, ['push'], 'cart')).toEqual(['push', 'cart']);
    expect(nextActivePath(manifest, ['push', 'cart'], 'home')).toEqual(['push', 'cart', 'home']);
    expect(nextActivePath(manifest, ['login', 'home', 'cart'], 'home')).toEqual(['login', 'home']);
    expect(nextActivePath(manifest, ['login', 'home'], 'push')).toEqual(['push']);
    expect(nextActivePath(manifest, null, 'detail')).toEqual(['login', 'home', 'detail']);
    expect(pathOf(pathKey(['a', 'b']))).toEqual(['a', 'b']);
  });
});
