import type { Logger } from './types';

export const createLogger = (namespace: string, verbose?: boolean): Logger => {
  if (!namespace) {
    return console;
  }

  return {
    debug: (message: string, ...args: unknown[]) => {
      if (verbose) {
        console.debug(`[${namespace}] ${message}`, ...args);
      }
    },
    info: (message: string, ...args: unknown[]) => {
      console.info(`[${namespace}] ${message}`, ...args);
    },
    warn: (message: string, ...args: unknown[]) => {
      console.warn(`[${namespace}] ${message}`, ...args);
    },
    error: (message: string, error?: Error) => {
      console.error(`[${namespace}] ${message}`, error);
    },
  };
}
