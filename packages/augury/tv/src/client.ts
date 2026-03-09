

import { add } from "./core/add";
import { DEFAULT_CACHE_TTL, DEFAULT_FEEDS, DEFAULT_LANGUAGE, DEFAULT_SYNC_INTERVAL } from "./core/constants";
import { discover } from './core/discover';
import { search } from "./core/search";
import type { TvAdapterClient, TVAdapterConfig, TVAdapterConfigInput, TVAdapterContext, TVServices } from "./core/types";
import { TMDBClient } from "./tmdb/client";
import { WatchModeClient } from "./watchmode/client";

export const createTvClient = (
  configInput: TVAdapterConfigInput,
  context: TVAdapterContext,
): TvAdapterClient => {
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
    async discover(watch?: boolean) {
      await discover(context, config, services);

      if (watch) {
        intervalId = setInterval(async () => {
          await discover(context, config, services);
        }, config.syncInterval);
      }
    },
    async search(
      term: string,
      addToVault?: boolean,
      contentTypes?: 'tv_shows' | 'movies' | 'both',
    ) {
      return search({ term, addToVault, contentTypes }, context, config, services);
    },
    async add(
      tmdbId: number,
      contentType: 'tv_shows' | 'movies',
    ) {
      return add({ tmdbId, contentType }, context, config, services);
    },
    async destroy() {
      if (intervalId) {
        clearInterval(intervalId);
      }
    }
  }
}
