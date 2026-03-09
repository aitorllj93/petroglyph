import type { Note, NoteMetadata } from '@petroglyph/core';
import type { TVAdapterData, TVAdapterMovieNote, TVAdapterNote, TVAdapterSeriesNote } from '../types';

export function isMovieNote(note: Note): note is TVAdapterMovieNote {
  return note.frontmatter.format === '[[Películas]]';
}

export function isSeriesNote(note: Note): note is TVAdapterSeriesNote {
  return note.frontmatter.format === '[[Series]]';
}

export function hasExternalIds(note: TVAdapterNote): boolean {
  return Array.isArray(note.frontmatter.external_ids) && note.frontmatter.external_ids.length > 0;
}

export function getTmdbId(note: TVAdapterNote): number | undefined {
  const tmdbEntry = note.frontmatter.external_ids?.find((id: string) => id.startsWith('tmdb:'));

  if (!tmdbEntry) {
    return undefined;
  }

  const parsed = parseInt(tmdbEntry.replace('tmdb:', ''), 10);
  return isNaN(parsed) ? undefined : parsed;
}

export function createEmptyMetadata(): NoteMetadata {
  return {
    links: [],
    embeds: [],
    tags: [],
    headings: [],
    footnotes: [],
    footnoteRefs: [],
    referenceLinks: [],
    listItems: [],
    blocks: [],
    sections: [],
    frontmatterLinks: [],
  };
}

export function createFeedNote<
  T extends TVAdapterData = TVAdapterData,
>(
  title: string,
  frontmatter: T,
): TVAdapterNote<T> {
  return {
    id: title,
    name: title,
    path: title,
    frontmatter: {
      ...frontmatter,
      last_synced: new Date().toISOString(),
    },
    content: frontmatter.description ?? '',
    rawContent: '',
    createdAt: new Date(),
    modifiedAt: new Date(),
    metadata: createEmptyMetadata(),
    persisted: false,
  };
}
