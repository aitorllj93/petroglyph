import type { Note } from '@petroglyph/core';
import type { Storage, Cache } from '@petroglyph/augury-core';

import type { TMDBClient } from '../tmdb/client';
import type { WatchModeClient } from '../watchmode/client';
import type { WatchModeIdIndex } from './watchmode-id-map';
import type { TVAdapterData } from '../types';
import type { WithFeeds } from './shared';
import { isMovieNote, isSeriesNote } from './shared';
import { cachedFetch } from './cache-utils';
import { enrichMovie, enrichSeries } from './enrich';

function hasExternalIds(note: Note<WithFeeds<TVAdapterData>>): boolean {
  return Array.isArray(note.frontmatter.external_ids) && note.frontmatter.external_ids.length > 0;
}

async function reconcileMovie(
  note: Note<WithFeeds<TVAdapterData>>,
  storage: Storage<WithFeeds<TVAdapterData>>,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
): Promise<Note<WithFeeds<TVAdapterData>>|undefined> {
  const title = note.frontmatter.title ?? note.name;

  if (!title) {
    throw new Error('Title is required');
  }

  const searchResults = await cachedFetch(
    cache,
    `tmdb:search:movie:${title}`,
    () => tmdb.searchMovies({ query: title, language }),
    ttl,
  );

  if (searchResults.results.length === 0) {
    console.warn(`[augury-tv] No TMDB results for movie: "${title}"`);
    return;
  }

  const firstResult = searchResults.results[0]!;
  const details = await cachedFetch(
    cache,
    `tmdb:movie:details:${firstResult.id}`,
    () => tmdb.getMovieDetails(firstResult.id, language),
    ttl,
  );

  const enriched = await enrichMovie(details, watchmode, wmIndex, cache, ttl);

  for (const field of Object.keys(note.frontmatter)) {
    const value = note.frontmatter[field as keyof typeof note.frontmatter];

    // val is null or undefined
    if (value === null || value === undefined) {
      delete note.frontmatter[field as keyof typeof note.frontmatter];
      continue;
    }
  }

  return {
    ...note,
    frontmatter: {
      ...enriched,
      ...note.frontmatter,
    },
  }
}

async function reconcileSeries(
  note: Note<WithFeeds<TVAdapterData>>,
  storage: Storage<WithFeeds<TVAdapterData>>,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
): Promise<Note<WithFeeds<TVAdapterData>>|undefined> {
  const title = note.frontmatter.title ?? note.name;

  if (!title) {
    throw new Error('Title is required');
  }

  const searchResults = await cachedFetch(
    cache,
    `tmdb:search:series:${title}`,
    () => tmdb.searchSeries({ query: title, language }),
    ttl,
  );

  if (searchResults.results.length === 0) {
    console.warn(`[augury-tv] No TMDB results for series: "${title}"`);
    return;
  }

  const firstResult = searchResults.results[0]!;
  const details = await cachedFetch(
    cache,
    `tmdb:series:details:${firstResult.id}`,
    () => tmdb.getSeriesDetails(firstResult.id, language),
    ttl,
  );

  const enriched = await enrichSeries(details, watchmode, wmIndex, cache, ttl);

  for (const field of Object.keys(note.frontmatter)) {
    const value = note.frontmatter[field as keyof typeof note.frontmatter];

    // val is null or undefined
    if (value === null || value === undefined) {
      delete note.frontmatter[field as keyof typeof note.frontmatter];
      continue;
    }
  }

  return {
    ...note,
    frontmatter: {
      ...enriched,
      ...note.frontmatter,
    },
  }
}

export async function reconcileStaticNote(
  note: Note<WithFeeds<TVAdapterData>>,
  storage: Storage<WithFeeds<TVAdapterData>>,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
): Promise<void> {
  if (hasExternalIds(note)) {
    return;
  }

  const title = note.frontmatter.title ?? note.name;

  if (!title) {
    return;
  }

  try {
    let noteToReconcile: Note<WithFeeds<TVAdapterData>> | undefined;
    if (isMovieNote(note)) {
      noteToReconcile = await reconcileMovie(note, storage, tmdb, watchmode, wmIndex, cache, language, ttl);
    } else if(isSeriesNote(note)) {
      noteToReconcile = await reconcileSeries(note, storage, tmdb, watchmode, wmIndex, cache, language, ttl);
    }

    if (noteToReconcile) {
      await storage.updateStaticNote(noteToReconcile);
    }
  } catch (error) {
    console.warn(`[augury-tv] Failed to reconcile "${title}":`, error);
  }
}

export async function reconcileStaticNotes(
  vaultEntries: Note<WithFeeds<TVAdapterData>>[],
  storage: Storage<WithFeeds<TVAdapterData>>,
  tmdb: TMDBClient,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  language: string,
  ttl: number,
): Promise<void> {
  for (const note of vaultEntries) {
    await reconcileStaticNote(note, storage, tmdb, watchmode, wmIndex, cache, language, ttl);
  }
}
