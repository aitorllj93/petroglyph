import { createCave } from '@petroglyph/core';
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

type RegisterAdapterFn<TData = Record<string, unknown>> = (config: AdapterConfig, adapter: Adapter<TData>) => void;

export const registerAdapter = <TData = Record<string, unknown>>(config: AdapterConfig<TData>, adapter: Adapter<TData>): void => {
  adapters.push({ config, adapter });
}
