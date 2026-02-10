import { createCave } from '@petroglyph/core';
import { LocalFileSystem } from '@petroglyph/fs/local';

import { createStorage, StorageOptions } from './storage';
import type { Adapter } from './types';

export * from './types';

const adapters: {
  config: AdapterConfig<any>;
  adapter: Adapter<any>;
}[] = [];

export type AdapterConfig<TData = Record<string, unknown>> = {
  caveDir: string;
  storage: StorageOptions<TData>;
}

export const registerAdapter = <TData = Record<string, unknown>>(config: AdapterConfig<TData>, adapter: Adapter<TData>): void => {
  adapters.push({ config, adapter });
}

export const bootstrap = async (): Promise<void> => {
  for (const { config, adapter } of adapters) {
    const cave = await createCave({
      fileSystem: new LocalFileSystem(config.caveDir),
    });
    const storage = createStorage(cave, config.storage);
    const cache = {
      get: async <T = unknown>(key: string) => {
        return undefined;
      },
      set: async <T = unknown>(key: string, value: T, ttl?: number) => {
        return undefined;
      },
      delete: async (key: string) => {
        return undefined;
      },
    };
    await adapter?.onInitialize?.({ cave, storage, cache });
  }
}
