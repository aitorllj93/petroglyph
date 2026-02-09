import { createCave } from '@petroglyph/core';
import { createStorage, StorageOptions } from './storage';
import type { Adapter } from './types';

export * from './types';

const adapters: {
  config: AdapterConfig;
  adapter: Adapter<any>;
}[] = [];

type AdapterConfig = {
  storage: StorageOptions;
}

type RegisterAdapterFn<TData = Record<string, unknown>> = (config: AdapterConfig, adapter: Adapter<TData>) => void;

export const registerAdapter = <TData = Record<string, unknown>>(config: AdapterConfig, adapter: Adapter<TData>): void => {
  adapters.push({ config, adapter });
}
