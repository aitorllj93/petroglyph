import { mapMovie } from "@segha/catalog-mapper-tmdb";
import { mapExternalIds, mapStreamUrls } from "@segha/catalog-mapper-watchmode";

import { TVAdapterConfig, TVAdapterContext, TVAdapterMovieNote, TVServices } from "../types";
import { cachedFetch } from "./cache-utils";
import { createFeedNote } from "./shared";
import { lookupByTitle, lookupByTmdbId, WatchModeIdIndex } from "./watchmode-id-map";

export async function getMovieMetadataByTmdbId(
  tmdbId: number,
  { cache, logger }: TVAdapterContext,
  { cacheTTL, language }: TVAdapterConfig,
  { tmdb, watchmode }: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<TVAdapterMovieNote | undefined> {
  const details = await cachedFetch(
    cache,
    `tmdb:movie:details:${tmdbId}`,
    () => tmdb.getMovieDetails(tmdbId, language),
    cacheTTL,
  );

  const mapped = mapMovie(details);

  const wmEntry = lookupByTmdbId(wmIndex, tmdbId, 'movie');

  if (!wmEntry) {
    logger.debug(`No WatchMode entry found for TMDB ID ${tmdbId}`);
    return createFeedNote(mapped.title, mapped);
  }

  const wmExternalIds = mapExternalIds(wmEntry);
  mapped.external_ids = [
    ...(new Set([...(mapped.external_ids ?? []), ...wmExternalIds])),
  ];

  const sources = await cachedFetch(
    cache,
    `watchmode:sources:${wmEntry['Watchmode ID']}`,
    () => watchmode.getTitleStreamingSources(wmEntry['Watchmode ID']),
    cacheTTL,
  );

  const streamUrls = mapStreamUrls(sources);
  Object.assign(mapped, streamUrls);

  return createFeedNote(mapped.title, mapped);
}

export async function getMovieMetadataByTitle(
  title: string,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<TVAdapterMovieNote | undefined> {
  const { cache, logger } = context;
  const { tmdb } = services;
  const { cacheTTL, language } = config;

  const wmEntry = lookupByTitle(wmIndex, title, 'movie');
  const tmdbId = wmEntry ? parseInt(wmEntry['TMDB ID'], 10) : undefined;

  if (tmdbId) {
    logger.debug(`Found Id mapping for movie: "${title}" with TMDB ID ${tmdbId}`);
    return getMovieMetadataByTmdbId(tmdbId, context, config, services, wmIndex);
  }

  const searchResults = await cachedFetch(
    cache,
    `tmdb:search:movie:${title}`,
    () => tmdb.searchMovies({ query: title, language }),
    cacheTTL,
  );

  if (searchResults.results.length === 0) {
    logger.debug(`No TMDB results for movie: "${title}"`);
    return undefined;
  }

  return getMovieMetadataByTmdbId(searchResults.results[0]!.id, context, config, services, wmIndex);
}

export async function reconcileMovie(
  note: TVAdapterMovieNote,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<TVAdapterMovieNote|undefined> {
  const title = note.frontmatter.title ?? note.name;

  if (!title) {
    throw new Error('Title is required');
  }

  const enrichedNote = await getMovieMetadataByTitle(title, context, config, services, wmIndex);

  context.logger.debug(`Got movie metadata for "${title}": ${enrichedNote?.frontmatter.external_ids?.join(', ')}`);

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
      ...enrichedNote?.frontmatter,
      ...note.frontmatter,
    },
  }
}
