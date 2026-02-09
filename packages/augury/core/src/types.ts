import type { ICave, Note } from '@petroglyph/core';

export type Storage<T = Record<string, unknown>> = {
  getStaticNotes: () => Promise<Note<T>[]>;
  updateStaticNote: (note: Note<T>) => Promise<void>;
  getFeedNotes: (feeds: string[], expired?: boolean) => Promise<Note<T>[]>;
  addFeedNote: (note: Note<T>) => Promise<void>;
  removeFeedNote: (note: Note<T>) => Promise<void>;
  updateFeedNote: (note: Note<T>) => Promise<void>;
  cleanupFeeds: (feeds: string[]) => Promise<void>;
}

type Cache<T = Record<string, unknown>> = {
  get: (path: string) => Promise<Note<T> | undefined>;
  set: (path: string, note: Note<T>, ttl?: number) => Promise<void>;
  delete: (path: string) => Promise<void>;
}

type Context<T = Record<string, unknown>> = {
  cave: ICave;
  storage: Storage<T>;
  cache: Cache<T>;
}

export type Adapter<T = Record<string, unknown>> = {
  onInitialize?: (
    context: Context<T>
  ) => Promise<void>;
  onNoteAdded?: (note: Note<T>, context: Context<T>) => Promise<void>;
  onNoteUpdated?: (note: Note<T>, context: Context<T>) => Promise<void>;
  onNoteDeleted?: (note: Note<T>, context: Context<T>) => Promise<void>;
  onDestroy?: (context: Context<T>) => Promise<void>;
}

export type CreateAdapterFn<TConfig extends Record<string, unknown> = Record<string, unknown>, TData = Record<string, unknown>> = (config: TConfig) => Adapter<TData>;
