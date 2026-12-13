export const PUBLIC_CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 500;

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

const entries = new Map<string, CacheEntry>();

export async function getPublicCached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const cached = entries.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value as T;
  if (cached) entries.delete(key);

  const value = await load();
  if (entries.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = entries.keys().next().value;
    if (oldestKey !== undefined) entries.delete(oldestKey);
  }
  entries.set(key, { value, expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS });
  return value;
}

export function invalidatePublicCache() {
  entries.clear();
}
