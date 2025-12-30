import type { PaginatedResult, PaginationOptions } from '../types';

/**
 * Internal cursor data structure
 */
interface CursorData {
  type: 'offset';
  offset: number;
}

/**
 * Encode pagination cursor to an opaque base64 string
 */
export function encodeCursor(offset: number): string {
  const data: CursorData = { type: 'offset', offset };
  return Buffer.from(JSON.stringify(data)).toString('base64');
}

/**
 * Decode pagination cursor from base64 string
 * Returns the offset value, or null if invalid
 */
export function decodeCursor(cursor: string): number | null {
  try {
    const json = Buffer.from(cursor, 'base64').toString('utf-8');
    const data = JSON.parse(json) as CursorData;
    if (data.type === 'offset' && typeof data.offset === 'number') {
      return data.offset;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Calculate the effective offset from pagination options
 * Cursor takes precedence over explicit offset
 */
export function getEffectiveOffset(options?: PaginationOptions): number {
  if (!options) return 0;

  // Cursor takes precedence
  if (options.cursor) {
    const cursorOffset = decodeCursor(options.cursor);
    if (cursorOffset !== null) {
      return cursorOffset;
    }
  }

  return options.offset ?? 0;
}

/**
 * Apply pagination to an array of items and return a PaginatedResult
 */
export function paginateArray<T>(
  items: T[],
  options?: PaginationOptions
): PaginatedResult<T> {
  const total = items.length;
  const offset = getEffectiveOffset(options);
  const limit = options?.limit;

  // Apply offset
  let paginatedItems = items.slice(offset);

  // Apply limit if specified
  if (limit !== undefined && limit > 0) {
    paginatedItems = paginatedItems.slice(0, limit);
  }

  // Calculate hasMore
  const endIndex = offset + paginatedItems.length;
  const hasMore = endIndex < total;

  // Generate next cursor if there are more items
  const nextCursor = hasMore ? encodeCursor(endIndex) : undefined;

  return {
    items: paginatedItems,
    total,
    hasMore,
    nextCursor,
  };
}

