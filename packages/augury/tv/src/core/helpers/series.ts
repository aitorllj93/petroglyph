import { mapSerie } from "@segha/catalog-mapper-tmdb";
import { mapExternalIds, mapStreamUrls } from "@segha/catalog-mapper-watchmode";

import { TVAdapterConfig, TVAdapterContext, TVAdapterSeriesNote, TVServices } from "../types";
import { cachedFetch } from "./cache-utils";
import { createFeedNote } from "./shared";
import { lookupByTitle, lookupByTmdbId, WatchModeIdIndex } from "./watchmode-id-map";

type MetadataOptions = {
  streamingSources: boolean;
}

export async function getSeriesMetadataByTmdbId(
  tmdbId: number,
  options: MetadataOptions = { streamingSources: true },
  { cache, logger }: TVAdapterContext,
  { cacheTTL, language }: TVAdapterConfig,
  { tmdb, watchmode }: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<TVAdapterSeriesNote | undefined> {
  const details = await cachedFetch(
    cache,
    `tmdb:series:details:${tmdbId}`,
    () => tmdb.getSeriesDetails(tmdbId, language),
    cacheTTL,
  );

  const mapped = mapSerie(details);
  (mapped as any).cssclasses = ['w-full'];

  const wmEntry = lookupByTmdbId(wmIndex, tmdbId, 'tv');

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

      const region = language.split('-')[1] ?? 'US';

      const streamUrls = mapStreamUrls(sources, { region });

      Object.assign(mapped, streamUrls);
    } catch {
      logger.debug(`Error getting streaming sources for TMDB ID ${tmdbId}: "${mapped.title}"`);
    }
  }

  return createFeedNote(mapped.title, mapped);
}

export async function searchSeriesMetadata(
  title: string,
  options: MetadataOptions = { streamingSources: true },
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<TVAdapterSeriesNote[]> {
  const { cache, logger } = context;
  const { tmdb } = services;
  const { cacheTTL, language } = config;

  const searchResponse = await cachedFetch(
    cache,
    `tmdb:search:series:${title}`,
    () => tmdb.searchSeries({ query: title, language }),
    cacheTTL,
  );

  if (searchResponse.results.length === 0) {
    logger.debug(`No TMDB results for series: "${title}"`);
    return [];
  }

  const results: TVAdapterSeriesNote[] = [];

  for (const result of searchResponse.results) {
    const tvSeries = await getSeriesMetadataByTmdbId(result.id, options, context, config, services, wmIndex);

    if (tvSeries) {
      results.push(tvSeries);
    }
  }

  return results;
}

export async function getSeriesMetadataByTitle(
  title: string,
  options: MetadataOptions = { streamingSources: true },
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<TVAdapterSeriesNote | undefined> {
  const { cache, logger } = context;
  const { tmdb } = services;
  const { cacheTTL, language } = config;

  const wmEntry = lookupByTitle(wmIndex, title, 'movie');
  const tmdbId = wmEntry ? parseInt(wmEntry['TMDB ID'], 10) : undefined;

  if (tmdbId) {
    logger.debug(`Found Id mapping for series: "${title}" with TMDB ID ${tmdbId}`);
    try {
      return await getSeriesMetadataByTmdbId(tmdbId, options, context, config, services, wmIndex);
    } catch {
      logger.debug(`Error getting series metadata by TMDB ID ${tmdbId}: "${title}"`);
    }
  }

  const searchResults = await cachedFetch(
    cache,
    `tmdb:search:series:${title}`,
    () => tmdb.searchSeries({ query: title, language }),
    cacheTTL,
  );
  if (searchResults.results.length === 0) {
    logger.debug(`No TMDB results for series: "${title}"`);
    return undefined;
  }

  return getSeriesMetadataByTmdbId(searchResults.results[0]!.id, options, context, config, services, wmIndex);
}

export async function reconcileSeries(
  note: TVAdapterSeriesNote,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<TVAdapterSeriesNote|undefined> {
  const tmdbIdStr = note.frontmatter.external_ids?.find(id => id.startsWith('tmdb:'))?.replace('tmdb:', '');
  const tmdbId = tmdbIdStr ? Number.parseInt(tmdbIdStr) : undefined;
  const title = note.frontmatter.title ?? note.name;

  if (!tmdbId && !title) {
    throw new Error('Title is required');
  }

  const enrichedNote = tmdbId ?
    await getSeriesMetadataByTmdbId(tmdbId, { streamingSources: true }, context, config, services, wmIndex) :
    await getSeriesMetadataByTitle(title, { streamingSources: true }, context, config, services, wmIndex);

  context.logger.debug(`Got series metadata for "${title}": ${enrichedNote?.frontmatter.external_ids?.join(', ')}`);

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
