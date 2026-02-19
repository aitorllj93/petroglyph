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

  await storage.cleanupFeeds([feedName]);

  context.logger.info(`Cleaned up existing similar movie notes for: ${note.name}`);

  const similar = await cachedFetch(
    cache,
    `tmdb:movie:similar:${tmdbId}`,
    () => services.tmdb.getMovieSimilar(tmdbId, { language: config.language }),
    config.cacheTTL,
  );

  context.logger.info(`Got similar movies for: ${note.name}`);

  for (const item of similar.results) {
    const tmdbKey = `tmdb:${item.id}`;

    if (existingTmdbIds.has(tmdbKey)) {
      continue;
    }

    try {
      const note = await getMovieMetadataByTmdbId(item.id, { streamingSources: false }, context, config, services, wmIndex);
      if (!note) {
        continue;
      }

      note.frontmatter.feeds = [feedName];
      await storage.addFeedNote(note);

      context.logger.info(`Added similar movie note: ${note.name} to ${feedName} feed`);
    } catch (error) {
      context.logger.error(`Failed to add similar movie note: ${note.name} to ${feedName} feed:`, error as Error);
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

  await storage.cleanupFeeds([feedName]);

  context.logger.info(`Cleaned up existing similar series notes for: ${note.name}`);

  const similar = await cachedFetch(
    cache,
    `tmdb:series:similar:${tmdbId}`,
    () => services.tmdb.getSeriesSimilar(tmdbId, { language: config.language }),
    config.cacheTTL,
  );

  context.logger.info(`Got similar series for: ${note.name}`);

  for (const item of similar.results) {
    const tmdbKey = `tmdb:${item.id}`;

    if (existingTmdbIds.has(tmdbKey)) {
      continue;
    }

    try {
      const note = await getSeriesMetadataByTmdbId(item.id, { streamingSources: false }, context, config, services, wmIndex);
      if (!note) {
        continue;
      }

      note.frontmatter.feeds = [feedName];
      await storage.addFeedNote(note);

      context.logger.info(`Added similar series note: ${note.name} to ${feedName} feed`);
    } catch (error) {
      context.logger.error(`Failed to add similar series note: ${note.name} to ${feedName} feed:`, error as Error);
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

  context.logger.info(`Generating notes-based feed for: ${note.name}`);

  try {
    if (isMovieNote(note)) {
      await generateMovieSimilarFeed(note, context, config, services, wmIndex, existingTmdbIds);
    } else if (isSeriesNote(note)) {
      await generateSeriesSimilarFeed(note, context, config, services, wmIndex, existingTmdbIds);
    }
  } catch (error) {
    context.logger.error(`Failed to generate content-based feed for "${note.name}":`, error as Error);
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

  context.logger.info('Generating notes-based feeds');

  for (const note of vaultEntries) {
    await generateContentBasedFeed(note, context, config, services, wmIndex, existingTmdbIds);
  }

  context.logger.info('Finished generating notes-based feeds');
}
