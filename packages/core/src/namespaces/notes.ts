import type { IFileSystem, DirEntry } from '@petroglyph/fs';
import type { IRenderer, RenderResult } from '@petroglyph/renderer';
import type { ISearchEngine } from '@petroglyph/search';
import { parseFrontmatter, serializeFrontmatter } from '@petroglyph/utils/frontmatter';
import { contentMatches, filenameMatches, findMatches, isMarkdownFile  } from '@petroglyph/utils/markdown';
import { parseNoteId, normalizePath, basenameWithoutExtension, findNearestMatch } from '@petroglyph/utils/path';
import type { ZodType } from 'zod';
import type {
  Note,
  INotesNamespace,
  ITypedNotesNamespace,
  GetNoteOptions,
  SearchOptions,
  CreateNoteOptions,
  UpdateNoteOptions,
  PaginationOptions,
  PaginatedResult,
  NoteSearchResult,
  SearchMatch,
  NoteFilter,
  UpsertNoteOptions,
} from '../types';
import {
  NoteNotFoundError,
  NoteExistsError,
  AmbiguousNoteError,
  RendererNotConfiguredError,
} from '../errors';
import {
  extractMetadata,
  paginateArray,
  matchesNoteFilter,
} from '../utils';
import { TypedNotesNamespace, TypedNotesNamespaceOptions } from './typed-notes';

/**
 * Callback for note changes (create/delete)
 */
export type NoteChangeCallback = (action: 'create' | 'delete', path: string) => void;

/**
 * Implementation of the notes namespace
 */
export class NotesNamespace implements INotesNamespace {
  constructor(
    private readonly fs: IFileSystem,
    private readonly renderer?: IRenderer,
    private readonly onNoteChange?: NoteChangeCallback,
    private readonly searchEngine?: ISearchEngine
  ) {}

  /**
   * List all notes in the cave
   */
  async listAll(options?: PaginationOptions): Promise<PaginatedResult<Note>> {
    const allPaths = await this.getAllMarkdownPaths('');
    const notes: Note[] = [];

    for (const path of allPaths) {
      try {
        const note = await this.loadNote(path);
        notes.push(note);
      } catch {
        // Skip files that can't be loaded as notes
      }
    }

    return paginateArray(notes, options);
  }

  /**
   * Get a note by ID (path, wikilink, or name)
   */
  async get(id: string, options?: GetNoteOptions): Promise<Note> {
    const parsed = parseNoteId(id);
    const normalizedPath = normalizePath(parsed.resolved);

    // If it's a full path, try to load directly
    if (parsed.isFullPath || parsed.hasExtension) {
      if (await this.fs.exists(normalizedPath)) {
        return this.loadNote(normalizedPath);
      }
      throw new NoteNotFoundError(id);
    }

    // Otherwise, search for matching notes
    const candidates = await this.findNotesByName(parsed.resolved);

    if (candidates.length === 0) {
      throw new NoteNotFoundError(id);
    }

    if (candidates.length === 1) {
      return this.loadNote(candidates[0]!);
    }

    // Multiple matches - use nearest resolution if provided
    if (options?.nearest) {
      const nearestPath = normalizePath(options.nearest);
      const best = findNearestMatch(parsed.resolved, candidates, nearestPath);
      if (best) {
        return this.loadNote(best);
      }
    }

    // Multiple matches without nearest - throw ambiguous error
    throw new AmbiguousNoteError(id, candidates);
  }

  /** Filter notes matching a filter object */
  async filter<T = Record<string, unknown>>(
    filter: NoteFilter<T>
  ): Promise<Note<T>[]> {
    // Get all notes
    const allNotesResult = await this.listAll();
    const allNotes = allNotesResult.items;

    // Filter notes based on the filter criteria
    const filtered: Note<T>[] = [];
    for (const note of allNotes) {
      if (matchesNoteFilter(note as Note<T>, filter)) {
        filtered.push(note as Note<T>);
      }
    }

    return filtered;
  }

  /**
   * Search notes by term
   *
   * If a search engine is configured, uses BM25 ranking for better relevance.
   * Otherwise, falls back to simple substring matching.
   */
  async search(
    term: string,
    options?: SearchOptions & PaginationOptions
  ): Promise<PaginatedResult<NoteSearchResult>> {
    const caseSensitive = options?.caseSensitive ?? false;

    // Use search engine if available for better relevance ranking
    if (this.searchEngine && !options?.filenameOnly) {
      const results = this.searchEngine.search(term);

      // Map search results back to notes with scores and matches
      const searchResults: NoteSearchResult[] = [];
      for (const result of results) {
        try {
          const note = await this.loadNote(result.id);

          // If caseSensitive option is provided, we need to post-filter
          if (caseSensitive && !contentMatches(note.content, term, true)) {
            continue;
          }

          const matches = this.extractMatches(note, term, caseSensitive, options);
          searchResults.push({
            note,
            score: result.score,
            matches,
          });
        } catch {
          // Skip notes that can't be loaded (may have been deleted)
        }
      }

      return paginateArray(searchResults, options);
    }

    // Fallback to simple substring matching
    const allNotesResult = await this.listAll();
    const searchResults: NoteSearchResult[] = [];

    for (const note of allNotesResult.items) {
      const searchFilename = !options?.contentOnly;
      const searchContent = !options?.filenameOnly;

      const hasFilenameMatch =
        searchFilename && filenameMatches(note.name, term, caseSensitive);
      const hasContentMatch =
        searchContent && contentMatches(note.content, term, caseSensitive);

      if (hasFilenameMatch || hasContentMatch) {
        const matches = this.extractMatches(note, term, caseSensitive, options);
        searchResults.push({
          note,
          score: 1.0, // No ranking available without search engine
          matches,
        });
      }
    }

    return paginateArray(searchResults, options);
  }

  /**
   * Extract match locations from a note for a search term
   */
  private extractMatches(
    note: Note,
    term: string,
    caseSensitive: boolean,
    options?: SearchOptions
  ): SearchMatch[] {
    const matches: SearchMatch[] = [];

    // Search in filename
    if (!options?.contentOnly) {
      const filenameTextMatches = findMatches(note.name, term, caseSensitive);
      for (const match of filenameTextMatches) {
        matches.push({
          text: match.text,
          start: match.start,
          end: match.end,
          field: 'filename',
        });
      }
    }

    // Search in content
    if (!options?.filenameOnly) {
      const contentTextMatches = findMatches(note.content, term, caseSensitive);
      for (const match of contentTextMatches) {
        matches.push({
          text: match.text,
          start: match.start,
          end: match.end,
          field: 'content',
        });
      }
    }

    return matches;
  }

  /**
   * Create a new note
   */
  async create(
    path: string,
    content: string,
    frontmatter?: Record<string, unknown>,
    options?: CreateNoteOptions
  ): Promise<Note> {
    const normalizedPath = normalizePath(path);

    // Check if note already exists
    if (!options?.overwrite && (await this.fs.exists(normalizedPath))) {
      throw new NoteExistsError(normalizedPath);
    }

    // Build the raw content
    const rawContent = serializeFrontmatter(frontmatter ?? {}, content);

    // Write the file
    await this.fs.writeTextFile(normalizedPath, rawContent);

    // Notify about the change (for index updates)
    this.onNoteChange?.('create', normalizedPath);

    // Return the created note
    return this.loadNote(normalizedPath);
  }

  /**
   * Upsert a note
   */
  async upsert(
    path: string,
    content: string,
    frontmatter?: Record<string, unknown>,
    options?: UpsertNoteOptions
  ): Promise<Note> {
    const existing = await this.get(path);

    if (existing) {
      return this.update(path, content, frontmatter, {
        mergeFrontmatter: options?.mergeFrontmatter ?? false,
      });
    }

    return this.create(path, content, frontmatter);
  }

  /**
   * Update an existing note
   */
  async update(
    id: string,
    content: string,
    frontmatter?: Record<string, unknown>,
    options?: UpdateNoteOptions
  ): Promise<Note> {
    // First, get the existing note to find its path
    const existing = await this.get(id);

    let finalFrontmatter: Record<string, unknown>;

    if (frontmatter === undefined) {
      // Keep existing frontmatter
      finalFrontmatter = existing.frontmatter;
    } else if (options?.mergeFrontmatter) {
      // Merge with existing frontmatter
      finalFrontmatter = { ...existing.frontmatter, ...frontmatter };
    } else {
      // Replace frontmatter
      finalFrontmatter = frontmatter;
    }

    // Build the raw content
    const rawContent = serializeFrontmatter(finalFrontmatter, content);

    // Write the file
    await this.fs.writeTextFile(existing.path, rawContent);

    // Return the updated note
    return this.loadNote(existing.path);
  }

  /**
   * Patch a note
   */
  async patch(
    id: string,
    content: string,
    frontmatter?: Record<string, unknown>,
  ): Promise<Note> {
    return this.update(id, content, frontmatter, {
      mergeFrontmatter: true,
    });
  }

  /**
   * Delete a note
   */
  async delete(id: string): Promise<void> {
    const note = await this.get(id);
    await this.fs.deleteFile(note.path);

    // Notify about the change (for index updates)
    this.onNoteChange?.('delete', note.path);
  }

  /**
   * Render a note to HTML
   */
  async render(note: Note): Promise<RenderResult> {
    if (!this.renderer) {
      throw new RendererNotConfiguredError();
    }

    return this.renderer.render(note.rawContent, {
      sourcePath: note.path,
    });
  }

  /**
   * Get a typed notes namespace
   */
  typed<T>(
    schema?: ZodType<T>,
    options?: TypedNotesNamespaceOptions<T>
  ): ITypedNotesNamespace<T> {
    return new TypedNotesNamespace<T>(this, schema, options);
  }

  // ============================================
  // Private helper methods
  // ============================================

  /**
   * Load a note from a path
   */
  private async loadNote(path: string): Promise<Note> {
    const rawContent = await this.fs.readTextFile(path);
    const stat = await this.fs.stat(path);
    const { frontmatter, content } = parseFrontmatter(rawContent);
    const metadata = extractMetadata(content, frontmatter);

    return {
      id: path,
      name: basenameWithoutExtension(path),
      path,
      frontmatter,
      content,
      rawContent,
      createdAt: stat.createdAt,
      modifiedAt: stat.modifiedAt,
      metadata,
      persisted: true,
    };
  }

  /**
   * Get all markdown file paths recursively
   */
  private async getAllMarkdownPaths(dir: string): Promise<string[]> {
    const paths: string[] = [];
    const entries = await this.listDirSafe(dir);

    for (const entry of entries) {
      if (entry.isDirectory) {
        const subPaths = await this.getAllMarkdownPaths(entry.path);
        paths.push(...subPaths);
      } else if (isMarkdownFile(entry.path)) {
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
   * Find all notes matching a name (without path or extension)
   */
  private async findNotesByName(name: string): Promise<string[]> {
    const allPaths = await this.getAllMarkdownPaths('');
    const normalizedName = name.toLowerCase();

    return allPaths.filter((path) => {
      const noteName = basenameWithoutExtension(path).toLowerCase();
      return noteName === normalizedName;
    });
  }
}

