import { describe, expect, it } from 'vitest';
import { getPublicCached, invalidatePublicCache } from '../src/lib/public-cache';

describe('public response cache', () => {
  it('reuses entries and clears them after public content changes', async () => {
    invalidatePublicCache();
    let loads = 0;
    const load = async () => ++loads;

    expect(await getPublicCached('public-cache-test', load)).toBe(1);
    expect(await getPublicCached('public-cache-test', load)).toBe(1);
    invalidatePublicCache();
    expect(await getPublicCached('public-cache-test', load)).toBe(2);
  });
});
