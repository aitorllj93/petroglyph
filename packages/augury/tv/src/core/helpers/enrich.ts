import type { Movie, TVSeries } from '@segha/catalog/es';
import type { MovieDetails, SerieDetails } from '@segha/tmdb';
import { mapMovie, mapSerie } from '@segha/catalog-mapper-tmdb';
import { mapExternalIds, mapStreamUrls } from '@segha/catalog-mapper-watchmode';

import type { WatchModeIdIndex } from './watchmode-id-map';
import { lookupByTmdbId } from './watchmode-id-map';
import { cachedFetch } from './cache-utils';
import { TVAdapterContext, TVServices } from '../types';

function mergeExternalIds(existing: string[], additional: string[]): string[] {
  const set = new Set([...existing, ...additional]);
  return [...set];
}

export async function enrichMovie(
  movieDetails: MovieDetails,
  context: TVAdapterContext,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
  ttl: number,
): Promise<Movie> {
  const { watchmode } = services;

  const mapped = mapMovie(movieDetails);

  const wmEntry = lookupByTmdbId(wmIndex, movieDetails.id, 'movie');

  if (wmEntry) {
    const wmExternalIds = mapExternalIds(wmEntry);
    mapped.external_ids = mergeExternalIds(mapped.external_ids ?? [], wmExternalIds);

    const sources = await cachedFetch(
      context.cache,
      `watchmode:sources:${wmEntry['Watchmode ID']}`,
      () => watchmode.getTitleStreamingSources(wmEntry['Watchmode ID']),
      ttl,
    );

    const streamUrls = mapStreamUrls(sources);
    Object.assign(mapped, streamUrls);
  }

  return mapped;
}

export async function enrichSeries(
  seriesDetails: SerieDetails,
  context: TVAdapterContext,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
  ttl: number,
): Promise<TVSeries> {
  const { watchmode } = services;

  const mapped = mapSerie(seriesDetails);

  const wmEntry = lookupByTmdbId(wmIndex, seriesDetails.id, 'tv');

  if (wmEntry) {
    const wmExternalIds = mapExternalIds(wmEntry);
    mapped.external_ids = mergeExternalIds(mapped.external_ids ?? [], wmExternalIds);

    const sources = await cachedFetch(
      context.cache,
      `watchmode:sources:${wmEntry['Watchmode ID']}`,
      () => watchmode.getTitleStreamingSources(wmEntry['Watchmode ID']),
      ttl,
    );

    const streamUrls = mapStreamUrls(sources);
    Object.assign(mapped, streamUrls);
  }

  return mapped;
}
