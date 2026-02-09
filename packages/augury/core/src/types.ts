type EntryData = Record<string, unknown>;


type Entry<T extends EntryData = EntryData> = {
  path: string;
  type: 'file' | 'directory';
  data: T;
}


type Storage = {
  //Vault Operations
  getStaticEntries: <T extends EntryData = EntryData>({ filters }: { filters?: Record<string, unknown> }) => Promise<Entry<T>[]>;
  // Feed entries.
  getFeedEntries: <T extends EntryData = EntryData>(feeds: string[], { filters }: { filters?: Record<string, unknown> }) => Promise<Entry<T>[]>;
  addFeedEntry: <T extends EntryData = EntryData>(entry: Entry<T>, feeds: string[]) => Promise<void>;
  removeFeedEntry: <T extends EntryData = EntryData>(entry: Entry<T>, feeds: string[]) => Promise<void>;
  updateFeedEntry: <T extends EntryData = EntryData>(entry: Entry<T>, feeds: string[]) => Promise<void>;
  deleteFeedEntry: <T extends EntryData = EntryData>(entry: Entry<T>, feeds: string[]) => Promise<void>;
  cleanupFeeds: (feeds: string[]) => Promise<void>
}

type Cache = {
  get: <T extends EntryData = EntryData>(path: string) => Promise<Entry<T> | undefined>;
  set: <T extends EntryData = EntryData>(path: string, entry: Entry<T>, ttl?: number) => Promise<void>;
  delete: (path: string) => Promise<void>;
}

type Context = {
  storage: Storage;
  cache: Cache;
}

export type Adapter = {
  onInitialize?: (
    context: Context
  ) => Promise<void>;
  onEntryAdded?: (entry: Entry, context: Context) => Promise<void>;
  onEntryUpdated?: (entry: Entry, context: Context) => Promise<void>;
  onEntryDeleted?: (entry: Entry, context: Context) => Promise<void>;
  onDestroy?: (context: Context) => Promise<void>;
}

export type CreateAdapterFn<TConfig extends Record<string, unknown> = Record<string, unknown>> = (config: TConfig) => Adapter;
