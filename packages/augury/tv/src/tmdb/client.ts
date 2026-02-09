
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

  async getNowPlayingMovies(params: PaginationParams = {}): Promise<MoviesResponse> {
    return this.request<MoviesResponse>('/movie/now_playing', {
      page: params.page,
      language: params.language,
    });
  }

  async getPopularMovies(params: PaginationParams = {}): Promise<MoviesResponse> {
    return this.request<MoviesResponse>('/movie/popular', {
      page: params.page,
      language: params.language,
    });
  }

  async getTopRatedMovies(params: PaginationParams = {}): Promise<MoviesResponse> {
    return this.request<MoviesResponse>('/movie/top_rated', {
      page: params.page,
      language: params.language,
    });
  }

  async getUpcomingMovies(params: PaginationParams = {}): Promise<MoviesResponse> {
    return this.request<MoviesResponse>('/movie/upcoming', {
      page: params.page,
      language: params.language,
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

  async getAiringTodaySeries(params: PaginationParams = {}): Promise<SeriesResponse> {
    return this.request<SeriesResponse>('/tv/airing_today', {
      page: params.page,
      language: params.language,
    });
  }

  async getOnTheAirSeries(params: PaginationParams = {}): Promise<SeriesResponse> {
    return this.request<SeriesResponse>('/tv/on_the_air', {
      page: params.page,
      language: params.language,
    });
  }

  async getPopularSeries(params: PaginationParams = {}): Promise<SeriesResponse> {
    return this.request<SeriesResponse>('/tv/popular', {
      page: params.page,
      language: params.language,
    });
  }

  async getTopRatedSeries(params: PaginationParams = {}): Promise<SeriesResponse> {
    return this.request<SeriesResponse>('/tv/top_rated', {
      page: params.page,
      language: params.language,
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

