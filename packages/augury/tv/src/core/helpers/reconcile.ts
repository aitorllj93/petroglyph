
import type { TVAdapterConfig, TVAdapterContext, TVAdapterMovieNote, TVAdapterNote, TVAdapterSeriesNote, TVServices } from '../types';
import { reconcileMovie } from './movie';
import { reconcileSeries } from './series';
import { hasExternalIds, isMovieNote, isSeriesNote } from './shared';
import type { WatchModeIdIndex } from './watchmode-id-map';

export async function reconcileStaticNote(
  note: TVAdapterNote,
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<void> {
  const { storage } = context;
  // if (hasExternalIds(note)) {
  //   return;
  // }

  const title = note.frontmatter.title ?? note.name;

  context.logger.debug(`Reconciling static note: "${title}"`);

  if (!title) {
    return;
  }

  try {
    let noteToReconcile: TVAdapterMovieNote | TVAdapterSeriesNote | undefined;
    if (isMovieNote(note)) {
      noteToReconcile = await reconcileMovie(note, context, config, services, wmIndex);
    } else if(isSeriesNote(note)) {
      noteToReconcile = await reconcileSeries(note, context, config, services, wmIndex);
    }

    if (noteToReconcile) {
      await storage.updateStaticNote(noteToReconcile);
    }

    context.logger.debug(`Reconciled static note: "${title} with external IDs: ${noteToReconcile?.frontmatter.external_ids?.join(', ')}"`);
  } catch (error) {
    context.logger.error(`Failed to reconcile "${title}":`, error as Error);
  }
}

export async function reconcileStaticNotes(
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<void> {
  const vaultEntries = await context.storage.getStaticNotes();
  context.logger.info(`Reconciling ${vaultEntries.length} static notes`);
  for (const note of vaultEntries) {
    await reconcileStaticNote(note, context, config, services, wmIndex);
  }
  context.logger.info('Finished reconciling static notes', vaultEntries.length);
}
