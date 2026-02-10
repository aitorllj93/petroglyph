import { mapSerie } from "@segha/catalog-mapper-tmdb";
import { mapExternalIds, mapStreamUrls } from "@segha/catalog-mapper-watchmode";

import { TVAdapterConfig, TVAdapterContext, TVAdapterSeriesNote, TVServices } from "../types";
import { cachedFetch } from "./cache-utils";
import { createFeedNote } from "./shared";
import { lookupByTitle, lookupByTmdbId, WatchModeIdIndex } from "./watchmode-id-map";

export async function getSeriesMetadataByTmdbId(
  tmdbId: number,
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

  const wmEntry = lookupByTmdbId(wmIndex, tmdbId, 'tv');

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

export async function getSeriesMetadataByTitle(
  title: string,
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
    return getSeriesMetadataByTmdbId(tmdbId, context, config, services, wmIndex);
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

  return getSeriesMetadataByTmdbId(searchResults.results[0]!.id, context, config, services, wmIndex);
}

export async function reconcileSeries(
  note: TVAdapterSeriesNote,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<TVAdapterSeriesNote|undefined> {
  const title = note.frontmatter.title ?? note.name;

  if (!title) {
    throw new Error('Title is required');
  }

  const enrichedNote = await getSeriesMetadataByTitle(title, context, config, services, wmIndex);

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
