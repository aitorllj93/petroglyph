import { Context } from '@petroglyph/augury-core';
import { Note } from '@petroglyph/core';
import type { Movie, TVSeries } from '@segha/catalog/es';
import type { Configuration as TMDBConfig } from "@segha/tmdb/api";
import type { Configuration as WatchModeConfig } from "@segha/watchmode/api";

import type { TMDBClient } from '../tmdb/client';
import type { WatchModeClient } from '../watchmode/client';

export type FeedName = 'movies_now_playing' | 'movies_popular' | 'movies_top_rated' | 'movies_upcoming' | 'series_airing_today' | 'series_on_the_air' | 'series_popular' | 'series_top_rated';
export type ContentBasedFeedName = 'content_based';

export type TVAdapterConfig = {
  cacheTTL: number;
  language: string;
  tmdb: TMDBConfig;
  syncInterval: number;
  watchmode: WatchModeConfig;
  feeds: (FeedName | ContentBasedFeedName)[];
};

type OptionalTVAdapterProperties = 'cacheTTL' | 'language' | 'syncInterval' | 'feeds';

export type TVAdapterConfigInput =
  Partial<Pick<TVAdapterConfig, OptionalTVAdapterProperties>> &
  Omit<TVAdapterConfig, OptionalTVAdapterProperties>;

export type TVAdapterData = Movie | TVSeries;

export type WithFeeds<T> = T & { feeds?: string[]; last_synced?: string };

export type TVAdapterContext = Context<WithFeeds<TVAdapterData>>;

export type TVAdapterMovieNote = Note<WithFeeds<Movie>>;
export type TVAdapterSeriesNote = Note<WithFeeds<TVSeries>>;

export type TVAdapterNote<T extends TVAdapterData = TVAdapterData> = Note<WithFeeds<T>>;

export type TVServices = {
  tmdb: TMDBClient;
  watchmode: WatchModeClient;
}

export type TvAdapterClient = {
  discover(watch?: boolean): Promise<void>;
  search(term: string, addToVault?: boolean): Promise<void>;
  add(tmdbId: number, contentType: 'tv_shows' | 'movies'): Promise<void>;
  destroy(): Promise<void>;
}
