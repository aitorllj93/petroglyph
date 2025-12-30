import { posix } from 'node:path';
import { InvalidPathError, PathSecurityError } from './errors.js';

/**
 * Normalize a path to use forward slashes and remove redundant separators
 */
export function normalizePath(path: string): string {
  // Convert backslashes to forward slashes
  const normalized = path.replace(/\\/g, '/');
  // Use posix.normalize to handle . and .. segments
  return posix.normalize(normalized);
}

/**
 * Join path segments using forward slashes
 */
export function joinPath(...segments: string[]): string {
  return posix.join(...segments);
}

/**
 * Get the directory name from a path
 */
export function dirname(path: string): string {
  return posix.dirname(path);
}

/**
 * Get the base name (file name) from a path
 */
export function basename(path: string): string {
  return posix.basename(path);
}

/**
 * Check if a path is absolute
 */
export function isAbsolute(path: string): boolean {
  return posix.isAbsolute(path);
}

/**
 * Validate that a path doesn't escape the base directory.
 * Returns the normalized path if valid.
 * @throws PathSecurityError if path attempts to escape base or is absolute
 * @throws InvalidPathError if path is invalid
 */
export function validatePath(path: string): string {
  if (!path || typeof path !== 'string') {
    throw new InvalidPathError(path, 'path must be a non-empty string');
  }

  // Check for null bytes (security issue)
  if (path.includes('\0')) {
    throw new InvalidPathError(path, 'path contains null bytes');
  }

  // Reject absolute paths (security issue - trying to access files outside base)
  if (path.startsWith('/') || /^[a-zA-Z]:/.test(path)) {
    throw new PathSecurityError(path);
  }

  const normalized = normalizePath(path);

  // Check if normalized path starts with .. (tries to escape)
  if (normalized.startsWith('..')) {
    throw new PathSecurityError(path);
  }

  // Check each segment for attempts to escape (after normalization, there shouldn't be any ..)
  const segments = normalized.split('/').filter(Boolean);
  for (const segment of segments) {
    if (segment === '..') {
      throw new PathSecurityError(path);
    }
  }

  // Remove leading ./ if present
  return normalized.replace(/^\.\//, '');
}

/**
 * Get all parent directories for a path
 */
export function getParentDirs(path: string): string[] {
  const normalized = normalizePath(path);
  const parts = normalized.split('/').filter(Boolean);
  const parents: string[] = [];

  for (let i = 1; i < parts.length; i++) {
    parents.push(parts.slice(0, i).join('/'));
  }

  return parents;
}

/**
 * Check if one path is a parent of another
 */
export function isParentPath(parent: string, child: string): boolean {
  const normalizedParent = normalizePath(parent);
  const normalizedChild = normalizePath(child);

  if (normalizedParent === '' || normalizedParent === '.') {
    return true;
  }

  return (
    normalizedChild.startsWith(normalizedParent + '/') ||
    normalizedChild === normalizedParent
  );
}

/**
 * Get the relative path from one path to another
 */
export function relativePath(from: string, to: string): string {
  return posix.relative(from, to);
}

/**
 * Convert a string to Uint8Array using UTF-8 encoding
 */
export function stringToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

/**
 * Convert a Uint8Array to string using UTF-8 encoding
 */
export function bytesToString(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Convert Uint8Array to base64 string
 */
export function bytesToBase64(bytes: Uint8Array): string {
  // Use Buffer for Node.js environment
  return Buffer.from(bytes).toString('base64');
}

/**
 * Convert base64 string to Uint8Array
 */
export function base64ToBytes(base64: string): Uint8Array {
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

