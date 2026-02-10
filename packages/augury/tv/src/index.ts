
import type { Cache, CreateAdapterFn, Storage } from '@petroglyph/augury-core';
import ms from 'ms';

import { TMDBClient } from './tmdb/client';
import { TVAdapterConfig, TVAdapterData } from './types';
import { WatchModeClient } from './watchmode/client';
import { buildWatchModeIdIndex } from './helpers/watchmode-id-map';
import { reconcileStaticNotes } from './helpers/reconcile';
import { generateFeeds } from './helpers/feeds';
import { generateContentBasedFeeds } from './helpers/content-based-feeds';
import { WithFeeds } from './helpers/shared';

export type { TVAdapterConfig, TVAdapterData };

const CACHE_TTL = 24 * 60 * 60 * 1000;

const createTVAdapter: CreateAdapterFn<TVAdapterConfig, TVAdapterData> = ({
  language,
  ...options
}: TVAdapterConfig) => {
  const tmdb = new TMDBClient(options.tmdb);
  const watchmode = new WatchModeClient(options.watchmode);

  let intervalId: NodeJS.Timeout | null = null;

  const run = async (storage: Storage<WithFeeds<TVAdapterData>>, cache: Cache) => {
    // 0. Build WatchMode ID index
    const wmIndex = await buildWatchModeIdIndex(watchmode, cache, CACHE_TTL);

    // 1-2. Get and reconcile static notes
    const vaultEntries = await storage.getStaticNotes();
    await reconcileStaticNotes(vaultEntries, storage, tmdb, watchmode, wmIndex, cache, language, CACHE_TTL);

    // Re-fetch after reconciliation
    const reconciledEntries = await storage.getStaticNotes();

    // Build set of existing TMDB IDs for dedup
    const existingTmdbIds = new Set<string>();
    for (const note of reconciledEntries) {
      const tmdbId = note.frontmatter.external_ids?.find((id) => id.startsWith('tmdb:'));
      if (tmdbId) existingTmdbIds.add(tmdbId);
    }

    // 3. Generate TMDB list feeds
    await generateFeeds(storage, tmdb, watchmode, wmIndex, cache, language, CACHE_TTL, existingTmdbIds);

    // 4. Generate content-based feeds
    await generateContentBasedFeeds(reconciledEntries, storage, tmdb, watchmode, wmIndex, cache, language, CACHE_TTL, existingTmdbIds);
  };

  return {
    onInitialize: async ({
      storage,
      cache,
    }) => {
      await run(storage, cache);

      intervalId = setInterval(async () => {
        await run(storage, cache);
      }, ms('1 day'));
    },
    onNoteAdded: async (note) => {
      // TODO: Reconcile new note and generate content-based feeds
      console.log('onNoteAdded', note);
    },
    onNoteUpdated: async (note) => {
      // TODO: Reconcile updated note and generate content-based feeds
      console.log('onNoteUpdated', note);
    },
    onNoteDeleted: async (note) => {
      // TODO: Remove note from feeds and delete content-based feeds
      console.log('onNoteDeleted', note);
    },
    onDestroy: async () => {
      if (intervalId) {
        clearInterval(intervalId);
      }
    },
  }
}

export default createTVAdapter;
