import type { IdMappingEntry } from '@segha/watchmode';

import { cachedFetch } from './cache-utils';
import { TVAdapterConfig, TVAdapterContext, TVServices } from '../types';

export type WatchModeIdIndex = Map<string, IdMappingEntry>;

function buildKey(tmdbType: string, tmdbId: string): string {
  return `${tmdbType}:${tmdbId}`;
}

export async function buildWatchModeIdIndex(
  services: TVServices,
  context: TVAdapterContext,
  config: TVAdapterConfig,
): Promise<WatchModeIdIndex> {
  const entries = await cachedFetch(
    context.cache,
    'watchmode:id_map',
    () => services.watchmode.getTitleIdMap(),
    config.cacheTTL,
  );

  const index: WatchModeIdIndex = new Map();

  for (const entry of entries) {
    if (entry['TMDB ID'] && entry['TMDB Type']) {
      index.set(buildKey(entry['TMDB Type'], entry['TMDB ID']), entry);
    }
  }

  return index;
}

export function lookupByTmdbId(
  index: WatchModeIdIndex,
  tmdbId: number,
  type: 'movie' | 'tv',
): IdMappingEntry | undefined {
  const tmdbType = type === 'movie' ? 'movie' : 'tv_series';
  return index.get(buildKey(tmdbType, String(tmdbId)));
}
