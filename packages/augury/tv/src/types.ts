import type { Movie, TVSeries } from '@segha/catalog/es';
import type { Configuration as TMDBConfig } from "@segha/tmdb/api";
import type { Configuration as WatchModeConfig } from "@segha/watchmode/api";

export type TVAdapterConfig = {
  language: string;
  tmdb: TMDBConfig;
  watchmode: WatchModeConfig;
}

export type TVAdapterData = Movie | TVSeries;
