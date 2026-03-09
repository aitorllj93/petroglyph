
import { searchMoviesMetadata } from "./helpers/movie";
import { searchSeriesMetadata } from "./helpers/series";
import { buildWatchModeIdIndex } from "./helpers/watchmode-id-map";

import type { TVAdapterConfig, TVAdapterContext, TVAdapterData, TVAdapterNote, TVServices } from "./types";

type SearchParams = {
  term: string;
  addToVault?: boolean;
  contentTypes?: 'tv_shows' | 'movies' | 'both';
}

export async function search(
  {
    term,
    addToVault,
    contentTypes = 'both',
  }: SearchParams,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices
) {
  const { logger } = context;

  logger.debug(`Starting search for query: ${term}`);

  const wmIndex = await buildWatchModeIdIndex(context, config, services);

  let searchResults: TVAdapterNote[] = [];

  if (contentTypes === 'both' || contentTypes === 'movies') {
    const movies = await searchMoviesMetadata(
      term,
      {
        streamingSources: addToVault ?? false,
      },
      context,
      config,
      services,
      wmIndex,
    );
    if (movies.length > 0) {
      searchResults.push(...movies);
      logger.info(`🎬 Movies:`);
      movies.map(r => logger.info(`  - ${r.persisted && '🗄️'} ${r.id} (${r.frontmatter.external_ids?.join(', ')})`));
    }
  }

  if (contentTypes === 'both' || contentTypes === 'tv_shows') {
    const series = await searchSeriesMetadata(
      term,
      {
        streamingSources: addToVault ?? false,
      },
      context,
      config,
      services,
      wmIndex,
    );
    if (series.length > 0) {
      searchResults.push(...series);
      logger.info(`📺 TV Series:`);
      series.map(r => logger.info(`  - ${r.persisted ? '🗄️' : ''} ${r.id} (${r.frontmatter.external_ids?.join(', ')})`));
    }
  }

  if (addToVault && searchResults.length > 0) {
    // Persist first
    await context.storage.addStaticNote(searchResults[0] as TVAdapterNote);

    logger.info(`Persisted note: ${searchResults[0]?.id}`);
  }
}
