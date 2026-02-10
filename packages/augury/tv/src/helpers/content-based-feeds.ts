import type { Note } from '@petroglyph/core';
import type { Storage, Cache } from '@petroglyph/augury-core';
import type { TMDBClient } from '../tmdb/client';
import type { WatchModeClient } from '../watchmode/client';
import type { WatchModeIdIndex } from './watchmode-id-map';
import type { TVAdapterData } from '../types';
import type { WithFeeds } from './shared';
import { isMovieNote, createFeedNote } from './shared';
import { cachedFetch } from './cache-utils';
import { enrichMovie, enrichSeries } from './enrich';

function getTmdbId(note: Note<WithFeeds<TVAdapterData>>): number | undefined {
  const tmdbEntry = note.frontmatter.external_ids?.find((id: string) => id.startsWith('tmdb:'));

  if (!tmdbEntry) {
    return undefined;
  }

  const parsed = parseInt(tmdbEntry.replace('tmdb:', ''), 10);
  return isNaN(parsed) ? undefined : parsed;
}

async function generateMovieSimilarFeed(
  note: Note<WithFeeds<TVAdapterData>>,
  storage: Storage<WithFeeds<TVAdapterData>>,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
  existingTmdbIds: Set<string>,
): Promise<void> {
  const feedName = `[[${note.name}]]`;
  const tmdbId = getTmdbId(note);
  if (!tmdbId) {
    return;
  }

  const similar = await cachedFetch(
    cache,
    `tmdb:movie:similar:${tmdbId}`,
    () => tmdb.getMovieSimilar(tmdbId, { language }),
    ttl,
  );

  for (const item of similar.results) {
    const tmdbKey = `tmdb:${item.id}`;

    if (existingTmdbIds.has(tmdbKey)) {
      continue;
    }

    try {
      const details = await cachedFetch(
        cache,
        `tmdb:movie:details:${item.id}`,
        () => tmdb.getMovieDetails(item.id, language),
        ttl,
      );

      const enriched = await enrichMovie(details, watchmode, wmIndex, cache, ttl);

      await storage.addFeedNote(createFeedNote(item.title, {
        ...enriched,
        feeds: [feedName],
        last_synced: new Date().toISOString(),
      }));
    } catch (error) {
      console.warn(`[augury-tv] Failed to enrich similar movie ${item.id}:`, error);
    }
  }
}

async function generateSeriesSimilarFeed(
  note: Note<WithFeeds<TVAdapterData>>,
  storage: Storage<WithFeeds<TVAdapterData>>,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
  existingTmdbIds: Set<string>,
): Promise<void> {
  const feedName = `[[${note.name}]]`;
  const tmdbId = getTmdbId(note);
  if (!tmdbId) {
    return;
  }

  const similar = await cachedFetch(
    cache,
    `tmdb:series:similar:${tmdbId}`,
    () => tmdb.getSeriesSimilar(tmdbId, { language }),
    ttl,
  );

  for (const item of similar.results) {
    const tmdbKey = `tmdb:${item.id}`;

    if (existingTmdbIds.has(tmdbKey)) {
      continue;
    }

    try {
      const details = await cachedFetch(
        cache,
        `tmdb:series:details:${item.id}`,
        () => tmdb.getSeriesDetails(item.id, language),
        ttl,
      );

      const enriched = await enrichSeries(details, watchmode, wmIndex, cache, ttl);

      await storage.addFeedNote(createFeedNote(item.name, {
        ...enriched,
        feeds: [feedName],
        last_synced: new Date().toISOString(),
      }));
    } catch (error) {
      console.warn(`[augury-tv] Failed to enrich similar series ${item.id}:`, error);
    }
  }
}

async function generateContentBasedFeed(
  note: Note<WithFeeds<TVAdapterData>>,
  storage: Storage<WithFeeds<TVAdapterData>>,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
  existingTmdbIds: Set<string>,
): Promise<void> {
  const tmdbId = getTmdbId(note);

  if (!tmdbId) {
    return;
  }

  const generateSimilarFeed = isMovieNote(note) ? generateMovieSimilarFeed : generateSeriesSimilarFeed;

  try {
    await generateSimilarFeed(
      note,
      storage,
      tmdb,
      watchmode,
      wmIndex,
      cache,
      language,
      ttl,
      existingTmdbIds
    );
  } catch (error) {
    console.warn(`[augury-tv] Failed to generate content-based feed for "${note.name}":`, error);
  }
}

export async function generateContentBasedFeeds(
  vaultEntries: Note<WithFeeds<TVAdapterData>>[],
  storage: Storage<WithFeeds<TVAdapterData>>,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
  existingTmdbIds: Set<string>,
): Promise<void> {
  for (const note of vaultEntries) {
    await generateContentBasedFeed(note, storage, tmdb, watchmode, wmIndex, cache, language, ttl, existingTmdbIds);
  }
}
