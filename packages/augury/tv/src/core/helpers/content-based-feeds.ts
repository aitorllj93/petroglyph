import type { WatchModeIdIndex } from './watchmode-id-map';
import type { TVAdapterConfig, TVAdapterContext, TVAdapterMovieNote, TVAdapterNote, TVAdapterSeriesNote, TVServices } from '../types';
import { isMovieNote, isSeriesNote, getTmdbId } from './shared';
import { cachedFetch } from './cache-utils';
import { getMovieMetadataByTmdbId } from './movie';
import { getSeriesMetadataByTmdbId } from './series';


async function generateMovieSimilarFeed(
  note: TVAdapterMovieNote,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
  existingTmdbIds: Set<string>,
): Promise<void> {
  const { cache, storage } = context;
  const feedName = `[[${note.name}]]`;
  const tmdbId = getTmdbId(note);
  if (!tmdbId) {
    return;
  }

  const similar = await cachedFetch(
    cache,
    `tmdb:movie:similar:${tmdbId}`,
    () => services.tmdb.getMovieSimilar(tmdbId, { language: config.language }),
    config.cacheTTL,
  );

  for (const item of similar.results) {
    const tmdbKey = `tmdb:${item.id}`;

    if (existingTmdbIds.has(tmdbKey)) {
      continue;
    }

    try {
      const note = await getMovieMetadataByTmdbId(item.id, context, config, services, wmIndex);
      if (!note) {
        continue;
      }

      note.frontmatter.feeds = [feedName];

      await storage.addFeedNote(note);
    } catch (error) {
      console.warn(`[augury-tv] Failed to enrich similar movie ${item.id}:`, error);
    }
  }
}

async function generateSeriesSimilarFeed(
  note: TVAdapterSeriesNote,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
  existingTmdbIds: Set<string>,
): Promise<void> {
  const { cache, storage } = context;
  const feedName = `[[${note.name}]]`;
  const tmdbId = getTmdbId(note);
  if (!tmdbId) {
    return;
  }

  const similar = await cachedFetch(
    cache,
    `tmdb:series:similar:${tmdbId}`,
    () => services.tmdb.getSeriesSimilar(tmdbId, { language: config.language }),
    config.cacheTTL,
  );

  for (const item of similar.results) {
    const tmdbKey = `tmdb:${item.id}`;

    if (existingTmdbIds.has(tmdbKey)) {
      continue;
    }

    try {
      const note = await getSeriesMetadataByTmdbId(item.id, context, config, services, wmIndex);
      if (!note) {
        continue;
      }

      note.frontmatter.feeds = [feedName];

      await storage.addFeedNote(note);
    } catch (error) {
      console.warn(`[augury-tv] Failed to enrich similar series ${item.id}:`, error);
    }
  }
}

async function generateContentBasedFeed(
  note: TVAdapterNote,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
  existingTmdbIds: Set<string>,
): Promise<void> {
  const tmdbId = getTmdbId(note);

  if (!tmdbId) {
    return;
  }

  try {
    if (isMovieNote(note)) {
      await generateMovieSimilarFeed(note, context, config, services, wmIndex, existingTmdbIds);
    } else if (isSeriesNote(note)) {
      await generateSeriesSimilarFeed(note, context, config, services, wmIndex, existingTmdbIds);
    }
  } catch (error) {
    console.warn(`[augury-tv] Failed to generate content-based feed for "${note.name}":`, error);
  }
}

export async function generateContentBasedFeeds(
  vaultEntries: TVAdapterNote[],
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
  existingTmdbIds: Set<string>,
): Promise<void> {
  if (!config.feeds.includes('content_based')) {
    return;
  }

  for (const note of vaultEntries) {
    await generateContentBasedFeed(note, context, config, services, wmIndex, existingTmdbIds);
  }
}
