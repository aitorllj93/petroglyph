import type { Movie, TVSeries } from '@segha/catalog/es';
import type { MovieDetails, SerieDetails } from '@segha/tmdb';
import type { Cache } from '@petroglyph/augury-core';
import { mapMovie, mapSerie } from '@segha/catalog-mapper-tmdb';
import { mapExternalIds, mapStreamUrls } from '@segha/catalog-mapper-watchmode';

import type { WatchModeClient } from '../watchmode/client';
import type { WatchModeIdIndex } from './watchmode-id-map';
import { lookupByTmdbId } from './watchmode-id-map';
import { cachedFetch } from './cache-utils';

function mergeExternalIds(existing: string[], additional: string[]): string[] {
  const set = new Set([...existing, ...additional]);
  return [...set];
}

export async function enrichMovie(
  movieDetails: MovieDetails,
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  ttl: number,
): Promise<Movie> {
  const mapped = mapMovie(movieDetails);

  const wmEntry = lookupByTmdbId(wmIndex, movieDetails.id, 'movie');

  if (wmEntry) {
    const wmExternalIds = mapExternalIds(wmEntry);
    mapped.external_ids = mergeExternalIds(mapped.external_ids ?? [], wmExternalIds);

    const sources = await cachedFetch(
      cache,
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
  watchmode: WatchModeClient,
  wmIndex: WatchModeIdIndex,
  cache: Cache,
  ttl: number,
): Promise<TVSeries> {
  const mapped = mapSerie(seriesDetails);

  const wmEntry = lookupByTmdbId(wmIndex, seriesDetails.id, 'tv');

  if (wmEntry) {
    const wmExternalIds = mapExternalIds(wmEntry);
    mapped.external_ids = mergeExternalIds(mapped.external_ids ?? [], wmExternalIds);

    const sources = await cachedFetch(
      cache,
      `watchmode:sources:${wmEntry['Watchmode ID']}`,
      () => watchmode.getTitleStreamingSources(wmEntry['Watchmode ID']),
      ttl,
    );

    const streamUrls = mapStreamUrls(sources);
    Object.assign(mapped, streamUrls);
  }

  return mapped;
}
