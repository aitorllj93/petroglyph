
import { getMovieMetadataByTmdbId } from "./helpers/movie";
import { getSeriesMetadataByTmdbId } from "./helpers/series";
import { buildWatchModeIdIndex } from "./helpers/watchmode-id-map";

import type { TVAdapterConfig, TVAdapterContext, TVAdapterNote, TVServices } from "./types";

type AddParams = {
  tmdbId: number;
  contentType: 'tv_shows' | 'movies';
}

export async function add(
  {
    tmdbId,
    contentType = 'tv_shows',
  }: AddParams,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices
) {
  const { logger } = context;

  logger.debug(`Starting adding content with tmdbId: ${tmdbId}`);

  const wmIndex = await buildWatchModeIdIndex(context, config, services);

  if (contentType === 'movies') {
    const movie = await getMovieMetadataByTmdbId(
      tmdbId,
      {
        streamingSources: true,
      },
      context,
      config,
      services,
      wmIndex,
    );
    if (movie) {
      await context.storage.addStaticNote(movie);
      logger.info(`Persisted note: ${movie?.id}`);
      return;
    }
  }

  if (contentType === 'tv_shows') {
    const serie = await getSeriesMetadataByTmdbId(
      tmdbId,
      {
        streamingSources: true,
      },
      context,
      config,
      services,
      wmIndex,
    );
    if (serie) {
      await context.storage.addStaticNote(serie);
      logger.info(`Persisted note: ${serie?.id}`);
      return;
    }
  }
}
