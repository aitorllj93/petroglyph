

import cacache from 'cacache';

import { Cache } from './types';

export const createCache = (
  cacheDir: string,
): Cache => {
  return {
    get: async <T = unknown>(key: string) => {
      const result = await cacache.get(cacheDir, key).catch((error) => {
        if (error.code === 'ENOENT') {
          return undefined;
        }
        throw error;
      });

      if (!result) {
        return undefined;
      }

      if (result.metadata?.expiresAt && result.metadata.expiresAt < Date.now()) {
        await cacache.rm(cacheDir, key);
        return undefined;
      }

      const raw = await result.data.toString('utf-8');
      return JSON.parse(raw) as T;
    },
    set: async <T = unknown>(key: string, value: T, ttl?: number) => {
      const expiresAt = ttl ? Date.now() + ttl : undefined;
      const raw = JSON.stringify(value);
      await cacache.put(cacheDir, key, raw, {
        metadata: { expiresAt },
      });
    },
    delete: async (key: string) => {
      await cacache.rm(cacheDir, key);
    },
  };
}
