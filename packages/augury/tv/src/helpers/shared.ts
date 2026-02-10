import type { Note, NoteMetadata } from '@petroglyph/core';
import type { TVAdapterData } from '../types';

export type WithFeeds<T> = T & { feeds?: string[]; last_synced?: string };

export function isMovieNote(note: Note<WithFeeds<TVAdapterData>>): boolean {
  return note.frontmatter.format === '[[Películas]]';
}

export function isSeriesNote(note: Note<WithFeeds<TVAdapterData>>): boolean {
  return note.frontmatter.format === '[[Series]]';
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

export function createFeedNote(
  title: string,
  frontmatter: WithFeeds<TVAdapterData>,
): Note<WithFeeds<TVAdapterData>> {
  return {
    id: title,
    name: title,
    path: title,
    frontmatter,
    content: frontmatter.description ?? '',
    rawContent: '',
    createdAt: new Date(),
    modifiedAt: new Date(),
    metadata: createEmptyMetadata(),
  };
}
