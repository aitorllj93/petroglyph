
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

  await storage.cleanupFeeds(FEED_NAMES);

  for (const feedDef of FEED_DEFINITIONS) {
    if (!config.feeds.includes(feedDef.name)) {
      continue;
    }

    const response = await cachedFetch(
      cache,
      `tmdb:feed:${feedDef.name}`,
      () => feedDef.fetcher(services, config.language),
      config.cacheTTL,
    );

    const createMediaNote = feedDef.type === 'movie' ?
      (tmdbId: number) => getMovieMetadataByTmdbId(tmdbId, context, config, services, wmIndex) :
      (tmdbId: number) => getSeriesMetadataByTmdbId(tmdbId, context, config, services, wmIndex);

    for (const item of response.results) {
      const tmdbKey = `tmdb:${item.id}`;

      if (existingTmdbIds.has(tmdbKey)) {
        continue;
      }

      try {
        const note = await createMediaNote(item.id);

        if (note) {
          note.frontmatter.feeds = [feedDef.name];
          await storage.addFeedNote(note);
        }
      } catch (error) {
        console.warn(`[augury-tv] Failed to process feed item ${item.id} for "${feedDef.name}":`, error);
      }
    }
  }
}
