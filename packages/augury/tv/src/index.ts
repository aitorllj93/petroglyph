import type { CreateAdapterFn } from '@petroglyph/augury-core';

import { DEFAULT_CACHE_TTL, DEFAULT_FEEDS, DEFAULT_LANGUAGE, DEFAULT_SYNC_INTERVAL } from './core/constants';
import { sync } from './core/sync';
import type { TVAdapterConfig, TVAdapterConfigInput, TVAdapterData, TVServices } from './core/types';

import { TMDBClient } from './tmdb/client';
import { WatchModeClient } from './watchmode/client';

export type { TVAdapterConfig, TVAdapterData };

const createTVAdapter: CreateAdapterFn<TVAdapterConfigInput, TVAdapterData> = (
  configInput: TVAdapterConfigInput
) => {
  const config: TVAdapterConfig = {
    cacheTTL: configInput.cacheTTL ?? DEFAULT_CACHE_TTL,
    language: configInput.language ?? DEFAULT_LANGUAGE,
    tmdb: configInput.tmdb,
    syncInterval: configInput.syncInterval ?? DEFAULT_SYNC_INTERVAL,
    watchmode: configInput.watchmode,
    feeds: configInput.feeds ?? DEFAULT_FEEDS,
  };

  const services: TVServices = {
    tmdb: new TMDBClient(config.tmdb),
    watchmode: new WatchModeClient(config.watchmode),
  };

  let intervalId: NodeJS.Timeout | null = null;

  return {
    name: 'augury-tv',
    onInitialize: async (context) => {
      await sync(context, config, services);

      intervalId = setInterval(async () => {
        await sync(context, config, services);
      }, config.syncInterval);
    },
    onNoteAdded: async (note) => {
      // TODO: Reconcile new note and generate content-based feeds
      console.log('onNoteAdded', note);
    },
    onNoteUpdated: async (note) => {
      // TODO: Reconcile updated note and generate content-based feeds
      console.log('onNoteUpdated', note);
    },
    onNoteDeleted: async (note) => {
      // TODO: Remove note from feeds and delete content-based feeds
      console.log('onNoteDeleted', note);
    },
    onDestroy: async () => {
      if (intervalId) {
        clearInterval(intervalId);
      }
    },
  }
}

export default createTVAdapter;
