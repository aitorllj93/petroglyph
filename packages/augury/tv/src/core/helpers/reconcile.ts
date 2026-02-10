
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
  if (hasExternalIds(note)) {
    return;
  }

  const title = note.frontmatter.title ?? note.name;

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
  } catch (error) {
    console.warn(`[augury-tv] Failed to reconcile "${title}":`, error);
  }
}

export async function reconcileStaticNotes(
  context: TVAdapterContext,
  config: TVAdapterConfig,
  services: TVServices,
  wmIndex: WatchModeIdIndex,
): Promise<void> {
  const vaultEntries = await context.storage.getStaticNotes();
  for (const note of vaultEntries) {
    await reconcileStaticNote(note, context, config, services, wmIndex);
  }
}
