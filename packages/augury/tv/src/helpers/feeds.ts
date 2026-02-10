import type { Storage, Cache } from '@petroglyph/augury-core';
import { Note } from '@petroglyph/core';
import type { Movie, MoviesResponse, Serie, SeriesResponse } from '@segha/tmdb';

import type { TMDBClient } from '../tmdb/client';
import type { WatchModeClient } from '../watchmode/client';
import type { WatchModeIdIndex } from './watchmode-id-map';
import type { TVAdapterData } from '../types';
import type { WithFeeds } from './shared';
import { createFeedNote } from './shared';
import { FEED_DEFINITIONS, FEED_NAMES, FeedDefinition } from './feed-definitions';
import { cachedFetch } from './cache-utils';
import { enrichMovie, enrichSeries } from './enrich';

const createMovieNote = async (
  item: Movie,
  feedDef: FeedDefinition,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
): Promise<Note<WithFeeds<TVAdapterData>>|undefined> => {
  const details = await cachedFetch(
    cache,
    `tmdb:movie:details:${item.id}`,
    () => tmdb.getMovieDetails(item.id, language),
    ttl,
  );

  const enriched = await enrichMovie(details, watchmode, wmIndex, cache, ttl);
  const title = (item as MoviesResponse['results'][number]).title;

  return createFeedNote(title, {
    ...enriched,
    feeds: [feedDef.name],
    last_synced: new Date().toISOString(),
  });
}

const createSeriesNote = async (
  item: Serie,
  feedDef: FeedDefinition,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
): Promise<Note<WithFeeds<TVAdapterData>>|undefined> => {
  const details = await cachedFetch(
    cache,
    `tmdb:series:details:${item.id}`,
    () => tmdb.getSeriesDetails(item.id, language),
    ttl,
  );

  const enriched = await enrichSeries(details, watchmode, wmIndex, cache, ttl);
  const title = (item as SeriesResponse['results'][number]).name;

  return createFeedNote(title, {
    ...enriched,
    feeds: [feedDef.name],
    last_synced: new Date().toISOString(),
  });
}
export async function generateFeeds(
  storage: Storage<WithFeeds<TVAdapterData>>,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
  existingTmdbIds: Set<string>,
): Promise<void> {
  await storage.cleanupFeeds(FEED_NAMES);

  for (const feedDef of FEED_DEFINITIONS) {
    const response = await cachedFetch(
      cache,
      `tmdb:feed:${feedDef.name}`,
      () => feedDef.fetcher(tmdb, language),
      ttl,
    );

    const createNote = feedDef.type === 'movie' ? createMovieNote : createSeriesNote;

    for (const item of response.results) {
      const tmdbKey = `tmdb:${item.id}`;

      if (existingTmdbIds.has(tmdbKey)) {
        continue;
      }

      try {
        const note = await createNote(item as any, feedDef, tmdb, watchmode, wmIndex, cache, language, ttl);

        if (note) {
          await storage.addFeedNote(note);
        }
      } catch (error) {
        console.warn(`[augury-tv] Failed to process feed item ${item.id} for "${feedDef.name}":`, error);
      }
    }
  }
}
