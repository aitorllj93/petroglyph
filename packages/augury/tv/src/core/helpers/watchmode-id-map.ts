import type { IdMappingEntry } from '@segha/watchmode';

import { cachedFetch } from './cache-utils';
import { TVAdapterConfig, TVAdapterContext, TVServices } from '../types';

export type WatchModeIdIndex = Map<string, IdMappingEntry>;

function buildKey(tmdbType: string, tmdbId: string): string {
  return `${tmdbType}:${tmdbId}`;
}

export async function buildWatchModeIdIndex(
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
): Promise<WatchModeIdIndex> {
  context.logger.debug('Building WatchMode ID index');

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

  context.logger.debug(`Built WatchMode ID index with ${index.size} entries`);

  return index;
}

export function lookupByTmdbId(
  index: WatchModeIdIndex,
  tmdbId: number,
  type: 'movie' | 'tv',
): IdMappingEntry | undefined {
  return index.get(buildKey(type, String(tmdbId)));
}

export function lookupByTitle(
  index: WatchModeIdIndex,
  title: string,
  type: 'movie' | 'tv',
): IdMappingEntry | undefined {
  return Array.from(index.values()).find((entry) => entry.Title === title);
}
