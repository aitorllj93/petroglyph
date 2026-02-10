import type { IdMappingEntry } from '@segha/watchmode';
import type { Cache } from '@petroglyph/augury-core';
import type { WatchModeClient } from '../watchmode/client';
import { cachedFetch } from './cache-utils';

export type WatchModeIdIndex = Map<string, IdMappingEntry>;

function buildKey(tmdbType: string, tmdbId: string): string {
  return `${tmdbType}:${tmdbId}`;
}

export async function buildWatchModeIdIndex(
  watchmode: WatchModeClient,
  cache: Cache,
  ttl: number,
): Promise<WatchModeIdIndex> {
  const entries = await cachedFetch(
    cache,
    'watchmode:id_map',
    () => watchmode.getTitleIdMap(),
    ttl,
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
