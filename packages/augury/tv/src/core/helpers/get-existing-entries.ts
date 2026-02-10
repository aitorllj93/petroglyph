import type { TVAdapterContext, TVAdapterNote } from '../types';

export async function getExistingEntries(context: TVAdapterContext): Promise<{
  staticNotes: TVAdapterNote[];
  feedNotes: TVAdapterNote[];
  tmdbIds: Set<string>;
}> {
  const staticNotes = await context.storage.getStaticNotes();
  const feedNotes = await context.storage.getFeedNotes();


  const tmdbIds = new Set<string>();
  for (const note of staticNotes) {
    const tmdbId = note.frontmatter.external_ids?.find((id: string) => id.startsWith('tmdb:'));
    if (tmdbId) tmdbIds.add(tmdbId);
  }

  return { staticNotes, feedNotes, tmdbIds };
}
