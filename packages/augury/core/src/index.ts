import { createCave } from '@petroglyph/core';
import type { FileSystemOptions } from '@petroglyph/fs';
import { LocalFileSystem } from '@petroglyph/fs/local';

import { createStorage, LoggerOptions, StorageOptions, WithFeeds } from './storage';
import type { Adapter, Context } from './types';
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
  fileSystemOptions?: FileSystemOptions;
  cacheDir?: string;
  storage: StorageOptions<TData>;
  logger?: LoggerOptions;
}

export const registerAdapter = <TData = Record<string, unknown>>(config: AdapterConfig<TData>, adapter: Adapter<TData>): void => {
  adapters.push({ config, adapter });
  coreLogger.info(`Registered adapter: ${adapter.name}`);
}

export const createContext = async <T = Record<string, unknown>>(
  name: string,
  config: AdapterConfig<WithFeeds<T>>
): Promise<Context<WithFeeds<T>>> => {
  const cave = await createCave({
    fileSystem: new LocalFileSystem(config.caveDir, config.fileSystemOptions),
  });

  const logger = createLogger(name, config.logger?.verbose);
  const storage = createStorage(cave, logger, config.storage);
  const cache = createCache(config.cacheDir ?? DEFAULT_CACHE_DIR);

  return {
    cave,
    storage,
    cache,
    logger,
  };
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
