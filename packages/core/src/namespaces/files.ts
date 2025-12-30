import type { IFileSystem, DirEntry } from '@petroglyph/fs';
import type {
  CaveFile,
  IFilesNamespace,
  GetFileOptions,
  FileSearchOptions,
  PaginationOptions,
  PaginatedResult,
  FileSearchResult,
  FileSearchMatch,
  FileContent,
  FileMetadata,
  IMetadataExtractor,
} from '../types';
import { FileNotFoundError, AmbiguousFileError } from '../errors';
import {
  paginateArray,
} from '../utils';
import { findNearestMatch } from '@petroglyph/utils/path';

import {
  normalizeFilePath,
  getExtension,
  getMimeType,
  getFilename,
  isObsidianSpecialPath,
  isTextFile,
  findFileMatches,
 } from '@petroglyph/utils/file';

/**
 * Callback for file changes (create/delete)
 */
export type FileChangeCallback = (action: 'create' | 'delete', path: string) => void;

/**
 * Implementation of the files namespace
 */
export class FilesNamespace implements IFilesNamespace {
  constructor(
    private readonly fs: IFileSystem,
    private readonly metadataExtractors: IMetadataExtractor[] = [],
    private readonly onFileChange?: FileChangeCallback
  ) {}

  /**
   * List all non-markdown files in the cave
   */
  async listAll(options?: PaginationOptions): Promise<PaginatedResult<CaveFile>> {
    const allPaths = await this.getAllFilePaths('');
    const files: CaveFile[] = [];

    for (const path of allPaths) {
      try {
        const file = await this.loadFile(path);
        files.push(file);
      } catch {
        // Skip files that can't be loaded
      }
    }

    return paginateArray(files, options);
  }

  /**
   * Get a file by ID (path or name)
   */
  async get(id: string, options?: GetFileOptions): Promise<CaveFile> {
    const normalizedPath = normalizeFilePath(id);

    // If it's a full path, try to load directly
    if (normalizedPath.includes('/')) {
      if (await this.fs.exists(normalizedPath)) {
        return this.loadFile(normalizedPath);
      }
      throw new FileNotFoundError(id);
    }

    // Otherwise, search for matching files
    const candidates = await this.findFilesByName(normalizedPath);

    if (candidates.length === 0) {
      throw new FileNotFoundError(id);
    }

    if (candidates.length === 1) {
      return this.loadFile(candidates[0]!);
    }

    // Multiple matches - use nearest resolution if provided
    if (options?.nearest) {
      const nearestPath = normalizeFilePath(options.nearest);
      const best = findNearestMatch(normalizedPath, candidates, nearestPath);
      if (best) {
        return this.loadFile(best);
      }
    }

    // Multiple matches without nearest - throw ambiguous error
    throw new AmbiguousFileError(id, candidates);
  }

  /**
   * Search files by term
   */
  async search(
    term: string,
    options?: FileSearchOptions & PaginationOptions
  ): Promise<PaginatedResult<FileSearchResult>> {
    const caseSensitive = options?.caseSensitive ?? false;
    const allFilesResult = await this.listAll();
    const searchResults: FileSearchResult[] = [];

    for (const file of allFilesResult.items) {
      // Filter by extensions if specified
      if (options?.extensions && options.extensions.length > 0) {
        if (!options.extensions.includes(file.extension)) {
          continue;
        }
      }

      const searchFilename = !options?.pathOnly;
      const searchPath = !options?.filenameOnly;

      const hasFilenameMatch =
        searchFilename && this.textMatches(file.name, term, caseSensitive);
      const hasPathMatch =
        searchPath && this.textMatches(file.path, term, caseSensitive);

      // Also search in metadata if present
      const hasMetadataMatch = this.searchInMetadata(
        file.metadata,
        term,
        caseSensitive
      );

      if (hasFilenameMatch || hasPathMatch || hasMetadataMatch) {
        const matches = this.extractMatches(file, term, caseSensitive, options);
        searchResults.push({
          file,
          score: 1.0, // No ranking without search engine
          matches,
        });
      }
    }

    return paginateArray(searchResults, options);
  }

  /**
   * Get file content as a stream (for large files)
   */
  async stream(file: CaveFile): Promise<ReadableStream<Uint8Array>> {
    // Read the file content
    const content = await this.fs.readFile(file.path);

    // Create a ReadableStream from the content
    return new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(content);
        controller.close();
      },
    });
  }

  /**
   * Get file content
   */
  async content(file: CaveFile): Promise<FileContent> {
    const data = await this.fs.readFile(file.path);
    const isText = isTextFile(file.extension);

    if (isText) {
      const text = new TextDecoder('utf-8').decode(data);
      return { data, text, isText: true };
    }

    return { data, isText: false };
  }

  /**
   * Delete a file
   */
  async delete(id: string): Promise<void> {
    const file = await this.get(id);
    await this.fs.deleteFile(file.path);

    // Notify about the change
    this.onFileChange?.('delete', file.path);
  }

  /**
   * Copy a file to a new location
   */
  async copy(id: string, dest: string): Promise<CaveFile> {
    const file = await this.get(id);
    const destPath = normalizeFilePath(dest);

    await this.fs.copyFile(file.path, destPath);

    // Notify about the new file
    this.onFileChange?.('create', destPath);

    return this.loadFile(destPath);
  }

  /**
   * Move a file to a new location
   */
  async move(id: string, dest: string): Promise<CaveFile> {
    const file = await this.get(id);
    const destPath = normalizeFilePath(dest);

    await this.fs.moveFile(file.path, destPath);

    // Notify about the change
    this.onFileChange?.('delete', file.path);
    this.onFileChange?.('create', destPath);

    return this.loadFile(destPath);
  }

  // ============================================
  // Private helper methods
  // ============================================

  /**
   * Load a file from a path
   */
  private async loadFile(path: string): Promise<CaveFile> {
    const stat = await this.fs.stat(path);
    const extension = getExtension(path);
    const name = getFilename(path);

    // Extract basic metadata
    const metadata = await this.extractMetadata(path, extension);

    return {
      id: path,
      name,
      path,
      extension,
      mimeType: getMimeType(extension),
      size: stat.size,
      createdAt: stat.createdAt,
      modifiedAt: stat.modifiedAt,
      metadata,
    };
  }

  /**
   * Extract metadata for a file
   */
  private async extractMetadata(
    path: string,
    extension: string
  ): Promise<FileMetadata> {
    const metadata: FileMetadata = {
      basic: {},
    };

    // Run custom extractors
    for (const extractor of this.metadataExtractors) {
      if (extractor.supports(extension)) {
        try {
          const content = await this.fs.readFile(path);
          const extended = await extractor.extract(path, content);
          metadata.extended = { ...metadata.extended, ...extended };
        } catch {
          // Skip if extraction fails
        }
      }
    }

    return metadata;
  }

  /**
   * Get all non-markdown file paths recursively
   */
  private async getAllFilePaths(dir: string): Promise<string[]> {
    const paths: string[] = [];
    const entries = await this.listDirSafe(dir);

    for (const entry of entries) {
      if (entry.isDirectory) {
        const subPaths = await this.getAllFilePaths(entry.path);
        paths.push(...subPaths);
      } else if (!isObsidianSpecialPath(entry.path)) {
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
   * Find all files matching a name
   */
  private async findFilesByName(name: string): Promise<string[]> {
    const allPaths = await this.getAllFilePaths('');
    const normalizedName = name.toLowerCase();

    return allPaths.filter((path) => {
      const fileName = getFilename(path).toLowerCase();
      return fileName === normalizedName;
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
   * Search in metadata object
   */
  private searchInMetadata(
    metadata: FileMetadata,
    term: string,
    caseSensitive: boolean
  ): boolean {
    const searchTerm = caseSensitive ? term : term.toLowerCase();

    // Search in extended metadata values
    if (metadata.extended) {
      for (const value of Object.values(metadata.extended)) {
        if (typeof value === 'string') {
          const searchValue = caseSensitive ? value : value.toLowerCase();
          if (searchValue.includes(searchTerm)) {
            return true;
          }
        }
      }
    }

    return false;
  }

  /**
   * Extract match locations from a file for a search term
   */
  private extractMatches(
    file: CaveFile,
    term: string,
    caseSensitive: boolean,
    options?: FileSearchOptions
  ): FileSearchMatch[] {
    const matches: FileSearchMatch[] = [];

    // Search in filename
    if (!options?.pathOnly) {
      const filenameMatches = findFileMatches(file.name, term, caseSensitive);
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
      const pathMatches = findFileMatches(file.path, term, caseSensitive);
      for (const match of pathMatches) {
        matches.push({
          text: match.text,
          start: match.start,
          end: match.end,
          field: 'path',
        });
      }
    }

    // Search in metadata
    if (file.metadata.extended) {
      for (const [key, value] of Object.entries(file.metadata.extended)) {
        if (typeof value === 'string') {
          const metadataMatches = findFileMatches(value, term, caseSensitive);
          for (const match of metadataMatches) {
            matches.push({
              text: match.text,
              start: match.start,
              end: match.end,
              field: 'metadata',
            });
          }
        }
      }
    }

    return matches;
  }
}

