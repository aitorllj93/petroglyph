/**
 * Regular expression to match wikilinks: [[note-name]] or [[path/to/note]]
 */
const WIKILINK_REGEX = /^\[\[([^\]]+)\]\]$/;

/**
 * Result of parsing a note identifier
 */
export interface ParsedNoteId {
  /** The original identifier */
  original: string;
  /** The resolved path or name (without brackets for wikilinks) */
  resolved: string;
  /** Whether this was a wikilink */
  isWikilink: boolean;
  /** Whether this is a full path (contains directory separator) */
  isFullPath: boolean;
  /** Whether this includes the .md extension */
  hasExtension: boolean;
}

/**
 * Parse a note identifier (path, wikilink, or name)
 * @param id - Note identifier
 * @returns Parsed identifier information
 */
export function parseNoteId(id: string): ParsedNoteId {
  const wikiMatch = id.match(WIKILINK_REGEX);
  const resolved = wikiMatch ? wikiMatch[1]! : id;

  return {
    original: id,
    resolved,
    isWikilink: !!wikiMatch,
    isFullPath: resolved.includes('/'),
    hasExtension: resolved.endsWith('.md'),
  };
}

/**
 * Normalize a note path to a consistent format
 * - Adds .md extension if missing
 * - Normalizes slashes
 * - Removes leading/trailing slashes
 * @param path - Path to normalize
 * @returns Normalized path
 */
export function normalizePath(path: string): string {
  let normalized = path
    // Replace backslashes with forward slashes
    .replace(/\\/g, '/')
    // Remove duplicate slashes
    .replace(/\/+/g, '/')
    // Remove leading/trailing slashes
    .replace(/^\/+|\/+$/g, '');

  // Add .md extension if missing
  if (!normalized.endsWith('.md')) {
    normalized += '.md';
  }

  return normalized;
}

/**
 * Get the directory part of a path
 * @param path - File path
 * @returns Directory path or empty string
 */
export function dirname(path: string): string {
  const lastSlash = path.lastIndexOf('/');
  if (lastSlash === -1) return '';
  return path.substring(0, lastSlash);
}

/**
 * Get the filename without directory
 * @param path - File path
 * @returns Filename
 */
export function basename(path: string): string {
  const lastSlash = path.lastIndexOf('/');
  return lastSlash === -1 ? path : path.substring(lastSlash + 1);
}

/**
 * Get the filename without extension
 * @param path - File path
 * @returns Filename without extension
 */
export function basenameWithoutExtension(path: string): string {
  const name = basename(path);
  const dotIndex = name.lastIndexOf('.');
  return dotIndex === -1 ? name : name.substring(0, dotIndex);
}

/**
 * Join path segments
 * @param segments - Path segments to join
 * @returns Joined path
 */
export function joinPath(...segments: string[]): string {
  return segments
    .filter(Boolean)
    .join('/')
    .replace(/\/+/g, '/');
}

/**
 * Calculate the "distance" between two paths for nearest resolution
 * Lower distance means closer relationship
 * @param path1 - First path
 * @param path2 - Second path
 * @returns Distance score (lower is better)
 */
export function pathDistance(path1: string, path2: string): number {
  const dir1 = dirname(path1).split('/').filter(Boolean);
  const dir2 = dirname(path2).split('/').filter(Boolean);

  // Count common prefix length
  let commonLength = 0;
  for (let i = 0; i < Math.min(dir1.length, dir2.length); i++) {
    if (dir1[i] === dir2[i]) {
      commonLength++;
    } else {
      break;
    }
  }

  // Distance = steps to go up from path1 + steps to go down to path2
  const stepsUp = dir1.length - commonLength;
  const stepsDown = dir2.length - commonLength;

  return stepsUp + stepsDown;
}

/**
 * Find the best match for a note name among candidates using nearest resolution
 * @param noteName - Name to resolve
 * @param candidates - List of candidate paths
 * @param nearestPath - Reference path for nearest resolution
 * @returns Best matching path or null if no match
 */
export function findNearestMatch(
  noteName: string,
  candidates: string[],
  nearestPath: string
): string | null {
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0]!;

  // Sort by distance to nearestPath
  const sorted = [...candidates].sort((a, b) => {
    const distA = pathDistance(nearestPath, a);
    const distB = pathDistance(nearestPath, b);
    return distA - distB;
  });

  return sorted[0]!;
}

