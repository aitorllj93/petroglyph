import type { MoviesResponse, SeriesResponse } from '@segha/tmdb';
import type { FeedName, TVServices } from '../types';

export type FeedType = 'movie' | 'tv';

export type FeedDefinition = {
  name: FeedName;
  type: FeedType;
  fetcher: (services: TVServices, language: string) => Promise<MoviesResponse | SeriesResponse>;
};

export const FEED_DEFINITIONS: FeedDefinition[] = [
  {
    name: 'movies_now_playing',
    type: 'movie',
    fetcher: ({ tmdb }, language) => tmdb.getNowPlayingMovies({ language }),
  },
  {
    name: 'movies_popular',
    type: 'movie',
    fetcher: ({ tmdb }, language) => tmdb.getPopularMovies({ language }),
  },
  {
    name: 'movies_top_rated',
    type: 'movie',
    fetcher: ({ tmdb }, language) => tmdb.getTopRatedMovies({ language }),
  },
  {
    name: 'movies_upcoming',
    type: 'movie',
    fetcher: ({ tmdb }, language) => tmdb.getUpcomingMovies({ language }),
  },
  {
    name: 'series_airing_today',
    type: 'tv',
    fetcher: ({ tmdb }, language) => tmdb.getAiringTodaySeries({ language }),
  },
  {
    name: 'series_on_the_air',
    type: 'tv',
    fetcher: ({ tmdb }, language) => tmdb.getOnTheAirSeries({ language }),
  },
  {
    name: 'series_popular',
    type: 'tv',
    fetcher: ({ tmdb }, language) => tmdb.getPopularSeries({ language }),
  },
  {
    name: 'series_top_rated',
    type: 'tv',
    fetcher: ({ tmdb }, language) => tmdb.getTopRatedSeries({ language }),
  },
];

export const FEED_NAMES = FEED_DEFINITIONS.map((def) => def.name);
