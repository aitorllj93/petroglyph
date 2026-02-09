import type { Adapter } from './types';

export * from './types';

const adapters: Adapter[] = [];

export const registerAdapter = (adapter: Adapter) => {
  adapters.push(adapter);
}
