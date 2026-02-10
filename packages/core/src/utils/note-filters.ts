import { contentMatches, filenameMatches } from '@petroglyph/utils/markdown';
import type { Note, NoteFilter, NoteGroupFilter, NoteSimpleFilter } from '../types';

/**
 * Check if a note matches a filter or filter group
 */
export function matchesNoteFilter<T = Record<string, unknown>>(
  note: Note<T>,
  filter: NoteFilter<T>
): boolean {
  // Check if it's a filter group
  if ('and' in filter || 'or' in filter || 'not' in filter) {
    return matchesFilterGroup(note, filter as NoteGroupFilter<T>);
  }

  // It's a simple filter
  return matchesSimpleFilter(note, filter as NoteSimpleFilter<T>);
}

/**
 * Check if a note matches a filter group (AND/OR/NOT logic)
 */
function matchesFilterGroup<T = Record<string, unknown>>(
  note: Note<T>,
  group: NoteGroupFilter<T>
): boolean {
  // Handle AND logic
  if (group.and !== undefined) {
    const conditions = Array.isArray(group.and) ? group.and : [group.and];
    return conditions.every((condition) => matchesNoteFilter(note, condition));
  }

  // Handle OR logic
  if (group.or !== undefined) {
    const conditions = Array.isArray(group.or) ? group.or : [group.or];
    return conditions.some((condition) => matchesNoteFilter(note, condition));
  }

  // Handle NOT logic
  if (group.not !== undefined) {
    return !matchesNoteFilter(note, group.not);
  }

  // Empty filter group matches nothing
  return false;
}

/**
 * Check if a note matches a simple filter
 */
function matchesSimpleFilter<T = Record<string, unknown>>(
  note: Note<T>,
  filter: NoteSimpleFilter<T>
): boolean {
  // Filter by path (substring match, case-insensitive)
  if (filter.path !== undefined) {
    const notePath = `${note.path.startsWith('/') ? '' : '/'}${note.path.toLowerCase()}`;
    const filterPath = filter.path.toLowerCase();
    if (!notePath.includes(filterPath)) {
      return false;
    }
  }

  // Filter by name (substring match, case-insensitive)
  if (filter.name !== undefined) {
    if (!filenameMatches(note.name, filter.name, false)) {
      return false;
    }
  }

  // Filter by content (substring match, case-insensitive)
  if (filter.content !== undefined) {
    if (!contentMatches(note.content, filter.content, false)) {
      return false;
    }
  }

  // Filter by frontmatter (deep equality - all properties must match)
  if (filter.frontmatter !== undefined) {
    if (!frontmatterMatches(note.frontmatter, filter.frontmatter)) {
      return false;
    }
  }

  return true;
}

/**
 * Check if note frontmatter matches filter frontmatter
 * All properties in filter must exist and match in note
 */
function frontmatterMatches<T>(
  noteFrontmatter: T,
  filterFrontmatter: T
): boolean {
  // If filter is empty object, match any frontmatter
  if (
    typeof filterFrontmatter === 'object' &&
    filterFrontmatter !== null &&
    Object.keys(filterFrontmatter).length === 0
  ) {
    return true;
  }

  // Deep equality check for all properties in filter
  for (const key in filterFrontmatter) {
    if (Object.prototype.hasOwnProperty.call(filterFrontmatter, key)) {
      const filterValue = (filterFrontmatter as Record<string, unknown>)[key];
      const noteValue = (noteFrontmatter as Record<string, unknown>)[key];

      // Deep equality check
      if (!deepEqual(filterValue, noteValue)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Deep equality check for values
 */
function deepEqual(a: unknown, b: unknown): boolean {
  // Primitive comparison
  if (a === b) {
    return true;
  }

  // Handle null/undefined
  if (a == null || b == null) {
    return a === b;
  }

  // Handle arrays
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return false;
    }
    return a.every((item, index) => deepEqual(item, b[index]));
  }

  // Handle objects
  if (typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const keysA = Object.keys(a as Record<string, unknown>);
    const keysB = Object.keys(b as Record<string, unknown>);

    if (keysA.length !== keysB.length) {
      return false;
    }

    return keysA.every((key) =>
      deepEqual(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key]
      )
    );
  }

  return false;
}
