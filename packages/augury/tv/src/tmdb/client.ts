
import { Spec, type Configuration } from '@segha/tmdb/api';
import type {
  BackdropSize,
  MoviesResponse,
  MovieDetails,
  PaginationParams,
  PosterSize,
  SearchMoviesParams,
  SearchSeriesParams,
  SeriesResponse,
  SerieDetails,
} from '@segha/tmdb';

import { TMDBError, TMDBAPIError } from './error';

const WATCH_PROVIDERS = {
  NETFLIX: 8,
  DISNEY_PLUS: 337,
  APPLE_TV: 350,
  PRIME_VIDEO: 119,
  FILMIN: 63,
  ATRES_PLAYER: 62,
  HBO_MAX: 1899,
  YOUTUBE_PREMIUM: 188,
  RTVE: 541,
  PLEX: 538,
  CRUNCHYROLL: 283,
}

const RELEASE_TYPES = {
  PREMIERE: '1',
  LIMITED_THEATRICAL: '2',
  THEATRICAL: '3',
  DIGITAL: '4',
  PHYSICAL: '5',
  TV: '6',
}

const MONETIZATION_TYPES = {
  FLATRATE: 'flatrate',
  FREE: 'free',
  ADS: 'ads',
  RENT: 'rent',
  BUY: 'buy',
}

const POPULARITY_DESC = 'popularity.desc';
const VOTE_AVERAGE_DESC = 'vote_average.desc';
const VOTE_COUNT_GTE = 200;
const WITHOUT_GENRES = '99,10755';

const DEFAULT_LANGUAGE = 'en-US';
const DEFAULT_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const DEFAULT_MONETIZATION_TYPES = [
  MONETIZATION_TYPES.FLATRATE,
  MONETIZATION_TYPES.FREE,
  MONETIZATION_TYPES.ADS
].join('|');
const DEFAULT_RELEASE_TYPES = [
  RELEASE_TYPES.LIMITED_THEATRICAL,
  RELEASE_TYPES.THEATRICAL,
  RELEASE_TYPES.DIGITAL
].join('|');
const DEFAULT_WATCH_PROVIDERS = [
  WATCH_PROVIDERS.PRIME_VIDEO,
  WATCH_PROVIDERS.NETFLIX,
  WATCH_PROVIDERS.APPLE_TV,
  WATCH_PROVIDERS.HBO_MAX,
  WATCH_PROVIDERS.ATRES_PLAYER,
  WATCH_PROVIDERS.YOUTUBE_PREMIUM,
  WATCH_PROVIDERS.RTVE,
].join('|');

type WatchProvidersResponse = {
  results: {
    display_priorities: Record<string, number>;
    display_priority: number;
    logo_path: string | null;
    provider_id: number;
    provider_name: string;
  }[]
};

export class TMDBClient {
  private apiKey: string;
  private baseUrl: Spec['baseUrl'] = 'https://api.themoviedb.org/3';
  private imageBaseUrl: Spec['imageBaseUrl'] = 'https://image.tmdb.org/t/p';

  constructor(config: Configuration) {
    this.apiKey = config.apiKey;

    if (!this.apiKey) {
      throw new Error('TMDB API key is required');
    }
  }

  async getMovieWatchProviders({
    language = DEFAULT_LANGUAGE,
  }: PaginationParams = {}): Promise<WatchProvidersResponse> {
    const watch_region = language.split('-')[1] ?? 'US';

    return this.request<WatchProvidersResponse>(`/watch/providers/movie`, {
      language,
      watch_region,
    });
  }

  async getNowPlayingMovies({
    page = 1,
    language = DEFAULT_LANGUAGE,
  }: PaginationParams = {}): Promise<MoviesResponse> {
    const timezone = DEFAULT_TIMEZONE;
    const watch_region = language.split('-')[1] ?? 'US';
    const formatter = new Intl.DateTimeFormat(language, {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const endOfCurrentWeek = formatter.format(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
    const previous30days = formatter.format(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
    const with_watch_monetization_types = DEFAULT_MONETIZATION_TYPES;
    const with_watch_providers = DEFAULT_WATCH_PROVIDERS;

    return this.request<MoviesResponse>('/discover/movie', {
      page,
      language,
      include_video: false,
      sort_by: POPULARITY_DESC,
      with_release_type: DEFAULT_RELEASE_TYPES,
      'release_date.gte': previous30days,
      'release_date.lte': endOfCurrentWeek,
      region: watch_region,
      timezone,
      watch_region,
      with_watch_monetization_types,
      with_watch_providers,
    });
  }

  async getPopularMovies({
    page = 1,
    language = DEFAULT_LANGUAGE,
  }: PaginationParams = {}): Promise<MoviesResponse> {
    const timezone = DEFAULT_TIMEZONE;
    const watch_region = language.split('-')[1] ?? 'US';
    const with_watch_monetization_types = DEFAULT_MONETIZATION_TYPES;
    const with_watch_providers = DEFAULT_WATCH_PROVIDERS;

    return this.request<MoviesResponse>('/discover/movie', {
      page,
      language,
      include_video: false,
      sort_by: POPULARITY_DESC,
      region: watch_region,
      timezone,
      watch_region,
      with_watch_monetization_types,
      with_watch_providers,
    });
  }

  async getTopRatedMovies({
    page = 1,
    language = DEFAULT_LANGUAGE,
  }: PaginationParams = {}): Promise<MoviesResponse> {
    const timezone = DEFAULT_TIMEZONE;
    const watch_region = language.split('-')[1] ?? 'US';
    const with_watch_monetization_types = DEFAULT_MONETIZATION_TYPES;
    const with_watch_providers = DEFAULT_WATCH_PROVIDERS;

    return this.request<MoviesResponse>('/discover/movie', {
      page,
      language,
      include_video: false,
      sort_by: VOTE_AVERAGE_DESC,
      'vote_count.gte': VOTE_COUNT_GTE,
      timezone,
      region: watch_region,
      without_genres: WITHOUT_GENRES,
      watch_region,
      with_watch_monetization_types,
      with_watch_providers,
    });
  }

  async getUpcomingMovies({
    page = 1,
    language = DEFAULT_LANGUAGE,
  }: PaginationParams = {}): Promise<MoviesResponse> {
    const timezone = DEFAULT_TIMEZONE;
    const formatter = new Intl.DateTimeFormat(language, {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const today = formatter.format(new Date());
    const next3months = formatter.format(new Date(Date.now() + 3 * 30 * 24 * 60 * 60 * 1000));
    const watch_region = language.split('-')[1] ?? 'US';
    const with_watch_monetization_types = DEFAULT_MONETIZATION_TYPES;
    const with_watch_providers = DEFAULT_WATCH_PROVIDERS;

    return this.request<MoviesResponse>('/discover/movie', {
      page,
      language,
      include_video: false,
      sort_by: POPULARITY_DESC,
      with_release_type: DEFAULT_RELEASE_TYPES,
      'release_date.gte': today,
      'release_date.lte': next3months,
      region: watch_region,
      timezone,
      watch_region,
      with_watch_monetization_types,
      // with_watch_providers,
    });
  }

  async searchMovies(params: SearchMoviesParams): Promise<MoviesResponse> {
    if (!params.query || params.query.trim() === '') {
      throw new Error('Search query is required');
    }

    return this.request<MoviesResponse>('/search/movie', {
      query: params.query,
      page: params.page,
      language: params.language,
      include_adult: params.include_adult,
      year: params.year,
    });
  }

  async getMovieDetails(movieId: number, language?: string): Promise<MovieDetails> {
    if (!movieId || movieId <= 0) {
      throw new Error('Valid movie ID is required');
    }

    return this.request<MovieDetails>(`/movie/${movieId}`, {
      append_to_response: 'images,videos,similar',
      include_image_language: language ? `${language},en-US,null` : undefined,
      language,
    });
  }

  async getMovieSimilar(movieId: number, params: PaginationParams = {}): Promise<MoviesResponse> {
    if (!movieId || movieId <= 0) {
      throw new Error('Valid movie ID is required');
    }
    return this.request<MoviesResponse>(`/movie/${movieId}/similar`, {
      page: params.page,
      language: params.language,
    });
  }

  async getSeriesSimilar(seriesId: number, params: PaginationParams = {}): Promise<SeriesResponse> {
    if (!seriesId || seriesId <= 0) {
      throw new Error('Valid series ID is required');
    }
    return this.request<SeriesResponse>(`/tv/${seriesId}/similar`, {
      page: params.page,
      language: params.language,
    });
  }

  async getAiringTodaySeries({
    page = 1,
    language = DEFAULT_LANGUAGE,
  }: PaginationParams = {}): Promise<SeriesResponse> {
    const timezone = DEFAULT_TIMEZONE;
    const today = new Intl.DateTimeFormat(language, {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const watch_region = language.split('-')[1] ?? 'US';
    const with_watch_monetization_types = DEFAULT_MONETIZATION_TYPES;
    const with_watch_providers = DEFAULT_WATCH_PROVIDERS;

    return this.request<SeriesResponse>('/discover/tv', {
      page,
      language,
      sort_by: POPULARITY_DESC,
      'air_date.gte': today,
      'air_date.lte': today,
      region: watch_region,
      timezone,
      watch_region,
      with_watch_monetization_types,
      with_watch_providers,
    });
  }

  async getOnTheAirSeries({
    page = 1,
    language = 'en-US',
  }: PaginationParams = {}): Promise<SeriesResponse> {
    const timezone = DEFAULT_TIMEZONE;
    const formatter = new Intl.DateTimeFormat(language, {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const today = formatter.format(new Date());
    const in7Days = formatter.format(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
    const watch_region = language.split('-')[1] ?? 'US';
    const with_watch_monetization_types = DEFAULT_MONETIZATION_TYPES;
    const with_watch_providers = DEFAULT_WATCH_PROVIDERS;

    return this.request<SeriesResponse>('/discover/tv', {
      page,
      language,
      sort_by: POPULARITY_DESC,
      'air_date.gte': today,
      'air_date.lte': in7Days,
      region: watch_region,
      timezone,
      watch_region,
      with_watch_monetization_types,
      with_watch_providers,
    });
  }

  async getPopularSeries({
    page = 1,
    language = DEFAULT_LANGUAGE,
  }: PaginationParams = {}): Promise<SeriesResponse> {
    const timezone = DEFAULT_TIMEZONE;
    const watch_region = language.split('-')[1] ?? 'US';
    const with_watch_monetization_types = DEFAULT_MONETIZATION_TYPES;
    const with_watch_providers = DEFAULT_WATCH_PROVIDERS;

    return this.request<SeriesResponse>('/discover/tv', {
      page,
      language,
      sort_by: POPULARITY_DESC,
      region: watch_region,
      timezone,
      watch_region,
      with_watch_monetization_types,
      with_watch_providers,
    });
  }

  async getTopRatedSeries({
    page = 1,
    language = DEFAULT_LANGUAGE,
  }: PaginationParams = {}): Promise<SeriesResponse> {
    const timezone = DEFAULT_TIMEZONE;
    const watch_region = language.split('-')[1] ?? 'US';
    const with_watch_monetization_types = DEFAULT_MONETIZATION_TYPES;
    const with_watch_providers = DEFAULT_WATCH_PROVIDERS;

    return this.request<SeriesResponse>('/discover/tv', {
      page,
      language,
      sort_by: VOTE_AVERAGE_DESC,
      'vote_count.gte': VOTE_COUNT_GTE,
      region: watch_region,
      timezone,
      watch_region,
      with_watch_monetization_types,
      with_watch_providers,
    });
  }

  async searchSeries(params: SearchSeriesParams): Promise<SeriesResponse> {
    if (!params.query || params.query.trim() === '') {
      throw new Error('Search query is required');
    }

    return this.request<SeriesResponse>('/search/tv', {
      query: params.query,
      page: params.page,
      language: params.language,
      include_adult: params.include_adult,
      year: params.year,
    });
  }

  async getSeriesDetails(seriesId: number, language?: string): Promise<SerieDetails> {
    if (!seriesId || seriesId <= 0) {
      throw new Error('Valid series ID is required');
    }

    return this.request<SerieDetails>(`/tv/${seriesId}`, {
      append_to_response: 'images,videos,similar',
      include_image_language: language ? `${language},en-US,null` : undefined,
      language,
    });
  }

  getImageUrl(path: string | null, size: PosterSize | BackdropSize = 'original'): string {
    if (!path) {
      return '';
    }

    return `${this.imageBaseUrl}/${size}${path}`;
  }

  private async request<T>(
    endpoint: string,
    params: Record<string, string | number | boolean | undefined> = {}
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}${endpoint}`);

    url.searchParams.append('api_key', this.apiKey);

    // TODO: Move to PaginationParams
    if (params.language && typeof params.language === 'string') {
      params.region = params.language?.split('-')[1] ?? 'US';
    }

    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        url.searchParams.append(key, String(value));
      }
    }

    try {
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData: TMDBError = await response.json().catch(() => ({
          status_code: response.status,
          status_message: response.statusText,
          success: false as const,
        }));

        throw new TMDBAPIError(
          errorData.status_message || 'An error occurred',
          errorData.status_code,
          errorData
        );
      }

      const data: T = await response.json();
      return data;
    } catch (error) {
      if (error instanceof TMDBAPIError) {
        throw error;
      }

      throw new TMDBAPIError(
        error instanceof Error ? error.message : 'Network error occurred',
        0
      );
    }
  }
}

