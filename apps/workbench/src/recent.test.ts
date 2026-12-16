import { describe, expect, it } from 'vitest';
import { addRecent, parseRecent, shortAddress } from './recent';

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

  it('shortens addresses without losing the path', () => {
    expect(shortAddress('http://localhost:5181/')).toBe('localhost:5181');
    expect(shortAddress('https://x.dev/proto/v7.html')).toBe('x.dev/proto/v7.html');
  });
});
