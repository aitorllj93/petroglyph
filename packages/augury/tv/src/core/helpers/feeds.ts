
import type { TVAdapterConfig, TVAdapterContext, TVServices } from '../types';

import { cachedFetch } from './cache-utils';
import { FEED_DEFINITIONS, FEED_NAMES } from './feed-definitions';
import { getMovieMetadataByTmdbId } from './movie';
import { getSeriesMetadataByTmdbId } from './series';
import type { WatchModeIdIndex } from './watchmode-id-map';

export async function generateFeeds(
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
  existingTmdbIds: Set<string>,
): Promise<void> {
  const { cache, storage } = context;

  context.logger.info('Generating TMDB list feeds');

  await storage.cleanupFeeds(FEED_NAMES);

  context.logger.info('Cleaned up existing TMDB list feeds');

  for (const feedDef of FEED_DEFINITIONS) {
    if (!config.feeds.includes(feedDef.name)) {
      continue;
    }

    context.logger.info(`Generating TMDB list feed: ${feedDef.name}`);

    const response = await feedDef.fetcher(services, config.language);

    await cachedFetch(
      cache,
      `tmdb:feed:${feedDef.name}`,
      () => feedDef.fetcher(services, config.language),
      config.cacheTTL,
    );

    context.logger.info(`Got TMDB list feed data: ${feedDef.name}`);

    const createMediaNote = feedDef.type === 'movie' ?
      (tmdbId: number) => getMovieMetadataByTmdbId(tmdbId, { streamingSources: false }, context, config, services, wmIndex) :
      (tmdbId: number) => getSeriesMetadataByTmdbId(tmdbId, { streamingSources: false }, context, config, services, wmIndex);

    for (const item of response.results) {
      const tmdbKey = `tmdb:${item.id}`;

      if (existingTmdbIds.has(tmdbKey)) {
        continue;
      }

      try {
        const note = await createMediaNote(item.id);
        if (!note) {
          continue;
        }

        note.frontmatter.feeds = [feedDef.name];
        await storage.addFeedNote(note);

        context.logger.info(`Added media note: ${note.name} to ${feedDef.name} feed`);
      } catch (error) {
        context.logger.error(`Failed to process feed item ${item.id} for "${feedDef.name}":`, error as Error);
      }
    }

    context.logger.info(`Finished generating TMDB list feed: ${feedDef.name}`);
  }

  context.logger.info('Finished generating TMDB list feeds');
}
