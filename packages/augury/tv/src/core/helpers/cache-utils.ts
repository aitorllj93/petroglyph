import type { Cache } from '@petroglyph/augury-core';

export async function cachedFetch<T>(
  cache: Cache,
  key: string,
  fetcher: () => Promise<T>,
  ttl?: number,
): Promise<T> {
  const cached = await cache.get<T>(key);

  if (cached !== undefined) {
    return cached;
  }

  const result = await fetcher();
  await cache.set(key, result, ttl);

  return result;
}
