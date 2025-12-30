import type { IFileSystem, DirEntry } from '@petroglyph/fs';
import type {
  Base,
  IViewExecutor,
  ViewData
} from '@petroglyph/bases';
import { findNearestMatch } from '@petroglyph/utils/path';


import type {
  IBasesNamespace,
  INotesNamespace,
  GetBaseOptions,
  BaseSearchOptions,
  PaginationOptions,
  PaginatedResult,
  BaseSearchResult,
  BaseSearchMatch,
} from '../types';


import {
  BaseNotFoundError,
  AmbiguousBaseError,
  ViewNotFoundError,
  ViewExecutorNotConfiguredError,
} from '../errors';

import {
  paginateArray,
  isBaseFile,
  getBaseName,
  normalizeBasePath,
  parseBaseYaml,
  getViewByNameOrIndex,
} from '../utils';

/**
 * Callback for base changes (create/delete)
 */
export type BaseChangeCallback = (action: 'create' | 'delete', path: string) => void;

/**
 * Implementation of the bases namespace
 */
export class BasesNamespace implements IBasesNamespace {
  constructor(
    private readonly fs: IFileSystem,
    private readonly notesNamespace?: INotesNamespace,
    private readonly viewExecutor?: IViewExecutor,
    private readonly onBaseChange?: BaseChangeCallback
  ) {}

  /**
   * List all bases in the cave
   */
  async listAll(options?: PaginationOptions): Promise<PaginatedResult<Base>> {
    const allPaths = await this.getAllBasePaths('');
    const bases: Base[] = [];

    for (const path of allPaths) {
      try {
        const base = await this.loadBase(path);
        bases.push(base);
      } catch {
        // Skip files that can't be loaded as bases
      }
    }

    return paginateArray(bases, options);
  }

  /**
   * Get a base by ID (path or name)
   */
  async get(id: string, options?: GetBaseOptions): Promise<Base> {
    const normalizedPath = normalizeBasePath(id);

    // If it's a full path (contains /), try to load directly
    if (id.includes('/')) {
      if (await this.fs.exists(normalizedPath)) {
        return this.loadBase(normalizedPath);
      }
      throw new BaseNotFoundError(id);
    }

    // Otherwise, search for matching bases
    const candidates = await this.findBasesByName(id);

    if (candidates.length === 0) {
      throw new BaseNotFoundError(id);
    }

    if (candidates.length === 1) {
      return this.loadBase(candidates[0]!);
    }

    // Multiple matches - use nearest resolution if provided
    if (options?.nearest) {
      const nearestPath = options.nearest;
      const best = findNearestMatch(id, candidates, nearestPath);
      if (best) {
        return this.loadBase(best);
      }
    }

    // Multiple matches without nearest - throw ambiguous error
    throw new AmbiguousBaseError(id, candidates);
  }

  /**
   * Search bases by term
   */
  async search(
    term: string,
    options?: BaseSearchOptions & PaginationOptions
  ): Promise<PaginatedResult<BaseSearchResult>> {
    const caseSensitive = options?.caseSensitive ?? false;
    const allBasesResult = await this.listAll();
    const searchResults: BaseSearchResult[] = [];

    for (const base of allBasesResult.items) {
      const searchFilename = !options?.pathOnly;
      const searchPath = !options?.filenameOnly;

      const hasFilenameMatch =
        searchFilename && this.textMatches(base.name, term, caseSensitive);
      const hasPathMatch =
        searchPath && this.textMatches(base.path, term, caseSensitive);

      if (hasFilenameMatch || hasPathMatch) {
        const matches = this.extractMatches(base, term, caseSensitive, options);
        searchResults.push({
          base,
          score: 1.0, // No ranking without search engine
          matches,
        });
      }
    }

    return paginateArray(searchResults, options);
  }

  /**
   * Execute a view from a base
   */
  async executeView<T = Record<string, unknown>>(base: Base, viewId: string | number): Promise<ViewData<T>> {
    // Find the view
    const view = getViewByNameOrIndex(base, viewId);

    if (!view) {
      throw new ViewNotFoundError(viewId, base.path);
    }

    // Check if view executor is configured
    if (!this.viewExecutor) {
      throw new ViewExecutorNotConfiguredError();
    }

    // Check if notes namespace is available
    if (!this.notesNamespace) {
      throw new ViewExecutorNotConfiguredError();
    }

    // Get all notes to pass to the executor
    const notesResult = await this.notesNamespace.listAll();
    const notes = notesResult.items;

    // Execute the view
    return this.viewExecutor.execute(base, view, notes);
  }

  // ============================================
  // Private helper methods
  // ============================================

  /**
   * Load a base from a path
   */
  private async loadBase(path: string): Promise<Base> {
    const rawContent = await this.fs.readTextFile(path);
    const stat = await this.fs.stat(path);
    const parsed = parseBaseYaml(rawContent, path);

    return {
      id: path,
      name: getBaseName(path),
      path,
      rawContent,
      createdAt: stat.createdAt,
      modifiedAt: stat.modifiedAt,
      ...parsed,
    };
  }

  /**
   * Get all base file paths recursively
   */
  private async getAllBasePaths(dir: string): Promise<string[]> {
    const paths: string[] = [];
    const entries = await this.listDirSafe(dir);

    for (const entry of entries) {
      if (entry.isDirectory) {
        const subPaths = await this.getAllBasePaths(entry.path);
        paths.push(...subPaths);
      } else if (isBaseFile(entry.path)) {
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
  private async findBasesByName(name: string): Promise<string[]> {
    const allPaths = await this.getAllBasePaths('');
    const normalizedName = name.toLowerCase().replace(/\.base$/i, '');

    return allPaths.filter((path) => {
      const baseName = getBaseName(path).toLowerCase();
      return baseName === normalizedName;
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
    base: Base,
    term: string,
    caseSensitive: boolean,
    options?: BaseSearchOptions
  ): BaseSearchMatch[] {
    const matches: BaseSearchMatch[] = [];

    // Search in filename
    if (!options?.pathOnly) {
      const filenameMatches = this.findTextMatches(base.name, term, caseSensitive);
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
      const pathMatches = this.findTextMatches(base.path, term, caseSensitive);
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

