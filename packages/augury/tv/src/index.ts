
import type { CreateAdapterFn } from '@petroglyph/augury-core';

import { TMDBClient } from './tmdb/client';
import { TVAdapterConfig, TVAdapterData } from './types';
import { WatchModeClient } from './watchmode/client';

export type { TVAdapterConfig, TVAdapterData };

const CACHE_TTL = 24 * 60 * 60 * 1000;

const createTVAdapter: CreateAdapterFn<TVAdapterConfig, TVAdapterData> = ({
  language,
  ...options
}: TVAdapterConfig) => {
  const tmdb = new TMDBClient(options.tmdb);
  const watchmode = new WatchModeClient(options.watchmode);


  return {
    onInitialize: async ({
      storage,
      cache,
    }) => {
      const vaultEntries = await storage.getStaticNotes();
    },
  }
}

export default createTVAdapter;
