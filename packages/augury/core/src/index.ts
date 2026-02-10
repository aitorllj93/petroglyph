import { createCave } from '@petroglyph/core';
import { LocalFileSystem } from '@petroglyph/fs/local';

import { createStorage, StorageOptions } from './storage';
import type { Adapter } from './types';
import { createCache } from './cache';
import { createLogger } from './logger';

export * from './types';

const DEFAULT_CACHE_DIR = './.cache';

const coreLogger = createLogger('augury-core');
const adapters: {
  config: AdapterConfig<any>;
  adapter: Adapter<any>;
}[] = [];

export type AdapterConfig<TData = Record<string, unknown>> = {
  caveDir: string;
  cacheDir?: string;
  storage: StorageOptions<TData>;
}

export const registerAdapter = <TData = Record<string, unknown>>(config: AdapterConfig<TData>, adapter: Adapter<TData>): void => {
  adapters.push({ config, adapter });
  coreLogger.info(`Registered adapter: ${adapter.name}`);
}

export const bootstrap = async (): Promise<void> => {
  for (const { config, adapter } of adapters) {
    const cave = await createCave({
      fileSystem: new LocalFileSystem(config.caveDir),
    });
    const logger = createLogger(adapter.name);
    const storage = createStorage(cave, logger, config.storage);
    const cache = createCache(config.cacheDir ?? DEFAULT_CACHE_DIR);

    coreLogger.info(`Initializing adapter: ${adapter.name}`);

    await adapter?.onInitialize?.({
      cave,
      storage,
      cache,
      logger,
    });
  }
}
