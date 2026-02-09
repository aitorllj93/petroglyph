import { TMDBClient } from './tmdb/client';
import { TVAdapterConfig } from './types';

import type { CreateAdapterFn } from '@petroglyph/augury-core';

import type { Movie } from '@segha/catalog/es';
import { WatchModeClient } from './watchmode/client';

const CACHE_TTL = 24 * 60 * 60 * 1000;

export default (function createTVAdapter({
  language,
  ...options
}: TVAdapterConfig) {
  const tmdb = new TMDBClient(options.tmdb);
  const watchmode = new WatchModeClient(options.watchmode);


  return {
    onInitialize: async ({
      storage,
      cache,
    }) => {
      const vaultEntries = await storage.getStaticEntries<Movie>({
        filters: {

        }
      });

      console.log('onInitialize');
    },
    onDestroy: async () => {
      console.log('onDestroy');
    },
    onEntryAdded: async (entry) => {
      console.log('onEntryAdded', entry);
    },
    onEntryUpdated: async (entry) => {
      console.log('onEntryUpdated', entry);
    },
    onEntryDeleted: async (entry) => {
      console.log('onEntryDeleted', entry);
    },
  }
}) satisfies CreateAdapterFn<TVAdapterConfig>;
