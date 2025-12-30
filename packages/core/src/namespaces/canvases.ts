import type { IFileSystem, DirEntry } from '@petroglyph/fs';
import type {
  Canvas,
} from '@petroglyph/canvases';
import { findNearestMatch } from '@petroglyph/utils/path';

import type {
  ICanvasesNamespace,
  GetCanvasOptions,
  CanvasSearchOptions,
  PaginationOptions,
  PaginatedResult,
  CanvasSearchResult,
  CanvasSearchMatch,
} from '../types';

import {
  CanvasNotFoundError,
  AmbiguousCanvasError,
} from '../errors';

import {
  paginateArray,
  isCanvasFile,
  getCanvasName,
  normalizeBasePath,
  parseCanvasYAML,
} from '../utils';

/**
 * Callback for canvas changes (create/delete)
 */
export type CanvasChangeCallback = (action: 'create' | 'delete', path: string) => void;

/**
 * Implementation of the canvases namespace
 */
export class CanvasesNamespace implements ICanvasesNamespace {
  constructor(
    private readonly fs: IFileSystem,
    private readonly onCanvasChange?: CanvasChangeCallback
  ) {}

  /**
   * List all canvases in the cave
   */
  async listAll(options?: PaginationOptions): Promise<PaginatedResult<Canvas>> {
    const allPaths = await this.getAllCanvasPaths('');
    const canvases: Canvas[] = [];

    for (const path of allPaths) {
      try {
        const canvas = await this.loadCanvas(path);
        canvases.push(canvas);
      } catch {
        // Skip files that can't be loaded as bases
      }
    }

    return paginateArray(canvases, options);
  }

  /**
   * Get a base by ID (path or name)
   */
  async get(id: string, options?: GetCanvasOptions): Promise<Canvas> {
    const normalizedPath = normalizeBasePath(id);

    // If it's a full path (contains /), try to load directly
    if (id.includes('/')) {
      if (await this.fs.exists(normalizedPath)) {
        return this.loadCanvas(normalizedPath);
      }
      throw new CanvasNotFoundError(id);
    }

    // Otherwise, search for matching bases
    const candidates = await this.findCanvasesByName(id);

    if (candidates.length === 0) {
      throw new CanvasNotFoundError(id);
    }

    if (candidates.length === 1) {
      return this.loadCanvas(candidates[0]!);
    }

    // Multiple matches - use nearest resolution if provided
    if (options?.nearest) {
      const nearestPath = options.nearest;
      const best = findNearestMatch(id, candidates, nearestPath);
      if (best) {
        return this.loadCanvas(best);
      }
    }

    // Multiple matches without nearest - throw ambiguous error
    throw new AmbiguousCanvasError(id, candidates);
  }

  /**
   * Search bases by term
   */
  async search(
    term: string,
    options?: CanvasSearchOptions & PaginationOptions
  ): Promise<PaginatedResult<CanvasSearchResult>> {
    const caseSensitive = options?.caseSensitive ?? false;
    const allCanvasesResult = await this.listAll();
    const searchResults: CanvasSearchResult[] = [];

    for (const canvas of allCanvasesResult.items) {
      const searchFilename = !options?.pathOnly;
      const searchPath = !options?.filenameOnly;

      const hasFilenameMatch =
        searchFilename && this.textMatches(canvas.name, term, caseSensitive);
      const hasPathMatch =
        searchPath && this.textMatches(canvas.path, term, caseSensitive);

      if (hasFilenameMatch || hasPathMatch) {
        const matches = this.extractMatches(canvas, term, caseSensitive, options);
        searchResults.push({
          canvas,
          score: 1.0, // No ranking without search engine
          matches,
        });
      }
    }

    return paginateArray(searchResults, options);
  }

  // ============================================
  // Private helper methods
  // ============================================

  /**
   * Load a canvas from a path
   */
  private async loadCanvas(path: string): Promise<Canvas> {
    const rawContent = await this.fs.readTextFile(path);
    const stat = await this.fs.stat(path);
    const parsed = parseCanvasYAML(rawContent, path);

    return {
      id: path,
      name: getCanvasName(path),
      path,
      rawContent,
      createdAt: stat.createdAt,
      modifiedAt: stat.modifiedAt,
      ...parsed,
    };
  }

  /**
   * Get all canvas file paths recursively
   */
  private async getAllCanvasPaths(dir: string): Promise<string[]> {
    const paths: string[] = [];
    const entries = await this.listDirSafe(dir);

    for (const entry of entries) {
      if (entry.isDirectory) {
        const subPaths = await this.getAllCanvasPaths(entry.path);
        paths.push(...subPaths);
      } else if (isCanvasFile(entry.path)) {
        paths.push(entry.path);
      }
    }

    return paths;
  }

  /**
   * List directory contents safely (returns empty array on error)
   */
  private async listDirSafe(dir: string): Promise<DirEntry[]> {
    try {
      return await this.fs.listDir(dir || '.');
    } catch {
      return [];
    }
  }

  /**
   * Find all bases matching a name
   */
  private async findCanvasesByName(name: string): Promise<string[]> {
    const allPaths = await this.getAllCanvasPaths('');
    const normalizedName = name.toLowerCase().replace(/\.canvas$/i, '');

    return allPaths.filter((path) => {
      const canvasName = getCanvasName(path).toLowerCase();
      return canvasName === normalizedName;
    });
  }

  /**
   * Check if text contains a term
   */
  private textMatches(
    text: string,
    term: string,
    caseSensitive: boolean
  ): boolean {
    if (caseSensitive) {
      return text.includes(term);
    }
    return text.toLowerCase().includes(term.toLowerCase());
  }

  /**
   * Extract match locations from a base for a search term
   */
  private extractMatches(
    canvas: Canvas,
    term: string,
    caseSensitive: boolean,
    options?: CanvasSearchOptions
  ): CanvasSearchMatch[] {
    const matches: CanvasSearchMatch[] = [];

    // Search in filename
    if (!options?.pathOnly) {
      const filenameMatches = this.findTextMatches(canvas.name, term, caseSensitive);
      for (const match of filenameMatches) {
        matches.push({
          text: match.text,
          start: match.start,
          end: match.end,
          field: 'filename',
        });
      }
    }

    // Search in path
    if (!options?.filenameOnly) {
      const pathMatches = this.findTextMatches(canvas.path, term, caseSensitive);
      for (const match of pathMatches) {
        matches.push({
          text: match.text,
          start: match.start,
          end: match.end,
          field: 'path',
        });
      }
    }

    return matches;
  }

  /**
   * Find all occurrences of a term in text
   */
  private findTextMatches(
    text: string,
    term: string,
    caseSensitive: boolean
  ): Array<{ text: string; start: number; end: number }> {
    // Empty term would cause infinite loop with indexOf
    if (!term) {
      return [];
    }

    const matches: Array<{ text: string; start: number; end: number }> = [];
    const searchText = caseSensitive ? text : text.toLowerCase();
    const searchTerm = caseSensitive ? term : term.toLowerCase();

    let index = 0;
    while ((index = searchText.indexOf(searchTerm, index)) !== -1) {
      matches.push({
        text: text.substring(index, index + term.length),
        start: index,
        end: index + term.length,
      });
      index += 1;
    }

    return matches;
  }
}

