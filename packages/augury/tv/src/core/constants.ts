import ms from 'ms';

import type { ContentBasedFeedName, FeedName } from './types';

export const DEFAULT_CACHE_TTL = 24 * 60 * 60 * 1000;
export const DEFAULT_LANGUAGE = 'en-US';
export const DEFAULT_FEEDS: (FeedName | ContentBasedFeedName)[] = [
  'movies_now_playing',
  'movies_popular',
  'movies_top_rated',
  'movies_upcoming',
  'series_airing_today',
  'series_on_the_air',
  'series_popular',
  'series_top_rated',
  'content_based',
];
export const DEFAULT_SYNC_INTERVAL = ms('1 day');
