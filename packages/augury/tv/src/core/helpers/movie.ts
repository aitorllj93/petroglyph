import { mapMovie } from "@segha/catalog-mapper-tmdb";
import { mapExternalIds, mapStreamUrls } from "@segha/catalog-mapper-watchmode";

import { TVAdapterConfig, TVAdapterContext, TVAdapterMovieNote, TVServices } from "../types";
import { cachedFetch } from "./cache-utils";
import { createFeedNote } from "./shared";
import { lookupByTitle, lookupByTmdbId, WatchModeIdIndex } from "./watchmode-id-map";

type MetadataOptions = {
  streamingSources: boolean;
}

export async function getMovieMetadataByTmdbId(
  tmdbId: number,
  options: MetadataOptions = { streamingSources: true },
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
  (mapped as any).cssclasses = ['w-full'];

  const wmEntry = lookupByTmdbId(wmIndex, tmdbId, 'movie');

  if (!wmEntry) {
    logger.debug(`No WatchMode entry found for TMDB ID ${tmdbId}`);
    return createFeedNote(mapped.title, mapped);
  }

  const wmExternalIds = mapExternalIds(wmEntry);
  mapped.external_ids = [
    ...(new Set([...(mapped.external_ids ?? []), ...wmExternalIds])),
  ];

  if (options.streamingSources) {
    try {
      const sources = await cachedFetch(
        cache,
        `watchmode:sources:${wmEntry['Watchmode ID']}`,
        () => watchmode.getTitleStreamingSources(wmEntry['Watchmode ID']),
        // 7 days cache TTL
        7 * 24 * 60 * 60 * 1000,
      );

      const streamUrls = mapStreamUrls(sources);
      Object.assign(mapped, streamUrls);
    } catch {
      logger.debug(`Error getting streaming sources for TMDB ID ${tmdbId}: "${mapped.title}"`);
    }
  }

  return createFeedNote(mapped.title, mapped);
}

export async function searchMoviesMetadata(
  title: string,
  options: MetadataOptions = { streamingSources: true },
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<TVAdapterMovieNote[]> {
  const { cache, logger } = context;
  const { tmdb } = services;
  const { cacheTTL, language } = config;

  const searchResponse = await cachedFetch(
    cache,
    `tmdb:search:movie:${title}`,
    () => tmdb.searchMovies({ query: title, language }),
    cacheTTL,
  );

  if (searchResponse.results.length === 0) {
    logger.debug(`No TMDB results for movie: "${title}"`);
    return [];
  }

  const results: TVAdapterMovieNote[] = [];

  for (const result of searchResponse.results) {
    const notes = await context.storage.getStaticNotes();
    const inVault = notes.find(n => n.frontmatter.external_ids?.some(id => id === `tmdb:${result.id}`));
    const movie = await getMovieMetadataByTmdbId(result.id, options, context, config, services, wmIndex);

    if (inVault) {
      // merge movie data
      if (movie) {
        inVault.frontmatter = Object.assign({}, movie?.frontmatter, inVault.frontmatter);
      }
      results.push(inVault as TVAdapterMovieNote);
    } else if (movie) {
      results.push(movie);
    }
  }

  return results;
}

export async function getMovieMetadataByTitle(
  title: string,
  options: MetadataOptions = { streamingSources: true },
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
    try {
      return await getMovieMetadataByTmdbId(tmdbId, options, context, config, services, wmIndex);
    } catch {
      logger.debug(`Error getting movie metadata by TMDB ID ${tmdbId}: "${title}"`);
    }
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

  return getMovieMetadataByTmdbId(searchResults.results[0]!.id, options, context, config, services, wmIndex);
}

export async function reconcileMovie(
  note: TVAdapterMovieNote,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<TVAdapterMovieNote|undefined> {
  const tmdbIdStr = note.frontmatter.external_ids?.find(id => id.startsWith('tmdb:'))?.replace('tmdb:', '');
  const tmdbId = tmdbIdStr ? Number.parseInt(tmdbIdStr) : undefined;
  const title = note.frontmatter.title ?? note.name;

  if (!tmdbId && !title) {
    throw new Error('TMDBID or Title is required');
  }

  const enrichedNote = tmdbId ?
    await getMovieMetadataByTmdbId(tmdbId, { streamingSources: true }, context, config, services, wmIndex) :
    await getMovieMetadataByTitle(title, { streamingSources: true }, context, config, services, wmIndex);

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
