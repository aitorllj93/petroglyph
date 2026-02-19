import { generateContentBasedFeeds } from "./helpers/content-based-feeds";
import { generateFeeds } from "./helpers/feeds";
import { getExistingEntries } from "./helpers/get-existing-entries";
import { reconcileStaticNotes } from "./helpers/reconcile";
import { buildWatchModeIdIndex } from "./helpers/watchmode-id-map";

import { TVAdapterConfig, TVAdapterContext, TVServices } from "./types";

export async function discover(context: TVAdapterContext, config: TVAdapterConfig, services: TVServices) {
  const { logger } = context;

  logger.info('Starting sync');

  try {
    // 0. Cleanup dangling feeds
    await context.storage.cleanupDanglingFeeds();

    // 0. Build WatchMode ID index
    const wmIndex = await buildWatchModeIdIndex(context, config, services);

    // 1-2. Get and reconcile static notes
    await reconcileStaticNotes(context, config, services, wmIndex);

    // Re-fetch after reconciliation
    const { staticNotes, tmdbIds } = await getExistingEntries(context);

    // 3. Generate TMDB list feeds
    await generateFeeds(context, config, services, wmIndex, tmdbIds);

    // 4. Generate content-based feeds
    await generateContentBasedFeeds(staticNotes, context, config, services, wmIndex, tmdbIds);

    logger.info('Sync completed');
  } catch (error) {
    logger.error('Sync failed', error as Error);
  }

  logger.info('Sync completed');
};
