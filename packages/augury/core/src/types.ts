import type { ICave, Note } from '@petroglyph/core';

export type Storage<T = Record<string, unknown>> = {
  getStaticNotes: () => Promise<Note<T>[]>;
  addStaticNote: (note: Note<T>) => Promise<void>;
  updateStaticNote: (note: Note<T>) => Promise<void>;
  getFeedNotes: (feeds?: string[], expired?: boolean) => Promise<Note<T>[]>;
  addFeedNote: (note: Note<T>) => Promise<void>;
  updateFeedNote: (note: Note<T>) => Promise<void>;
  removeFeedNote: (note: Note<T>) => Promise<void>;
  cleanupFeeds: (feeds: string[]) => Promise<void>;
  cleanupDanglingFeeds: () => Promise<void>;
}

export type Cache = {
  get: <T = unknown>(key: string) => Promise<T | undefined>;
  set: <T = unknown>(key: string, value: T, ttl?: number) => Promise<void>;
  delete: (key: string) => Promise<void>;
};

export type Logger = {
  debug: (message: string, ...args: unknown[]) => void;
  info: (message: string, ...args: unknown[]) => void;
  warn: (message: string, ...args: unknown[]) => void;
  error: (message: string, error?: Error) => void;
};

export type Context<T = Record<string, unknown>> = {
  cave: ICave;
  storage: Storage<T>;
  cache: Cache;
  logger: Logger;
}

export type Adapter<T = Record<string, unknown>> = {
  name: string;
  onInitialize?: (
    context: Context<T>
  ) => Promise<void>;
  onNoteAdded?: (note: Note<T>, context: Context<T>) => Promise<void>;
  onNoteUpdated?: (note: Note<T>, context: Context<T>) => Promise<void>;
  onNoteDeleted?: (note: Note<T>, context: Context<T>) => Promise<void>;
  onDestroy?: (context: Context<T>) => Promise<void>;
}

export type CreateAdapterFn<TConfig extends Record<string, unknown> = Record<string, unknown>, TData = Record<string, unknown>> = (config: TConfig) => Adapter<TData>;
