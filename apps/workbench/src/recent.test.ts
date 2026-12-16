import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addRecent, createRemovals, normalizeAddress, parseRecent, removeRecent, shortAddress, UNDO_MS } from './recent';

describe('recent prototypes', () => {
  it('reads both the old address list and named entries', () => {
    const raw = JSON.stringify(['http://a/', { url: 'http://b/', name: 'B' }, { url: 'http://c/', name: 3 }, null, { name: 'no url' }]);
    expect(parseRecent(raw)).toEqual([{ url: 'http://a/' }, { url: 'http://b/', name: 'B' }, { url: 'http://c/' }]);
  });

  it('survives missing and broken storage', () => {
    expect([parseRecent(null), parseRecent('{'), parseRecent('{}')]).toEqual([[], [], []]);
  });

  it('moves a known address to the front with its new name and keeps six', () => {
    const list = ['a', 'b', 'c', 'd', 'e', 'f'].map((url) => ({ url }));
    expect(addRecent(list, { url: 'c', name: 'C' }).map((r) => r.name ?? r.url)).toEqual(['C', 'a', 'b', 'd', 'e', 'f']);
    expect(addRecent(list, { url: 'g' }).map((r) => r.url)).toEqual(['g', 'a', 'b', 'c', 'd', 'e']);
  });

  it('removes one address', () => {
    expect(removeRecent([{ url: 'a' }, { url: 'b' }], 'a')).toEqual([{ url: 'b' }]);
  });

  it.each([
    ['localhost:5173', 'http://localhost:5173/'],
    [' http://localhost:5173 ', 'http://localhost:5173/'],
    ['https://x.dev/proto/v7.html', 'https://x.dev/proto/v7.html'],
    ['/proto.html', '/proto.html'],
    ['   ', ''],
    ['"C:\\내 작업\\a #1.html"', 'file:///C:/%EB%82%B4%20%EC%9E%91%EC%97%85/a%20%231.html'],
    ['file:///C:/proto/a.html', 'file:///C:/proto/a.html'],
    ['http://', 'http://'],
  ])('reads a typed address: %s', (typed, address) => {
    expect(normalizeAddress(typed)).toBe(address);
  });

  it('shortens addresses without losing the path', () => {
    expect(shortAddress('http://localhost:5181/')).toBe('localhost:5181');
    expect(shortAddress('https://x.dev/proto/v7.html')).toBe('x.dev/proto/v7.html');
    expect(shortAddress(normalizeAddress('C:\\proto\\로그인 #50%.html'))).toBe('로그인 #50%.html');
    expect(shortAddress('file:///C:/proto/50%.html')).toBe('50%.html');
  });
});

describe('removing with undo', () => {
  let pending: string[];
  let gone: string[];
  let removals: ReturnType<typeof createRemovals>;

  beforeEach(() => {
    vi.useFakeTimers();
    pending = [];
    gone = [];
    removals = createRemovals({ onChange: (urls) => (pending = urls), onForget: (url) => gone.push(url) });
  });
  afterEach(() => vi.useRealTimers());

  it('removes for good only after the undo time', () => {
    removals.remove('a');
    vi.advanceTimersByTime(UNDO_MS - 1);
    expect([pending, gone]).toEqual([['a'], []]);
    vi.advanceTimersByTime(1);
    expect([pending, gone]).toEqual([[], ['a']]);
  });

  it('keeps an entry that was taken back', () => {
    removals.remove('a');
    removals.remove('b');
    removals.undo('a');
    vi.advanceTimersByTime(UNDO_MS);
    expect([pending, gone]).toEqual([[], ['b']]);
  });

  it('removes everything pending at once when the list closes, and only once', () => {
    removals.remove('a');
    removals.remove('b');
    removals.flush();
    vi.advanceTimersByTime(UNDO_MS);
    expect([pending, gone]).toEqual([[], ['a', 'b']]);
  });
});
