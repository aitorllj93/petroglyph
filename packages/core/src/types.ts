import type { IFileSystemAdapter } from '@petroglyph/fs';
import type { IRenderer, RenderResult } from '@petroglyph/ssr';
import type { ZodType } from 'zod';

/**
 * Represents a markdown note in the cave
 */
export interface Note<T = Record<string, unknown>> {
  /** Unique identifier - relative path from cave root: "Notes/my-note.md" */
  id: string;
  /** Name without extension: "my-note" */
  name: string;
  /** Full path relative to cave root */
  path: string;
  /** Parsed frontmatter metadata */
  frontmatter: T;
  /** Content without frontmatter */
  content: string;
  /** Original raw content including frontmatter */
  rawContent: string;
  /** File creation timestamp */
  createdAt: Date;
  /** File modification timestamp */
  modifiedAt: Date;
}

/**
 * Options for getting a note
 */
export interface GetNoteOptions {
  /**
   * Reference note path for nearest resolution.
   * When provided, resolves ambiguous note names relative to this path.
   */
  nearest?: string;
}

/**
 * Options for searching notes
 */
export interface SearchOptions {
  /** Search only in filenames */
  filenameOnly?: boolean;
  /** Search only in content */
  contentOnly?: boolean;
  /** Case-sensitive search (default: false) */
  caseSensitive?: boolean;
}

/**
 * Options for creating a note
 */
export interface CreateNoteOptions {
  /** Whether to overwrite if the note already exists */
  overwrite?: boolean;
}

/**
 * Options for updating a note
 */
export interface UpdateNoteOptions {
  /** If true, merge frontmatter with existing instead of replacing */
  mergeFrontmatter?: boolean;
}

/**
 * Configuration options for creating a Cave
 */
export interface CaveOptions {
  /** File system adapter for reading/writing files */
  fileSystem: IFileSystemAdapter;
  /** Optional renderer for converting markdown to HTML */
  renderer?: IRenderer;
}

/**
 * Typed notes namespace with schema validation
 */
export interface ITypedNotesNamespace<T> {
  /**
   * List all notes that match the schema
   */
  listAll(): Promise<Note<T>[]>;

  /**
   * Get a note by ID, validating against the schema
   * @param id - Note identifier (path, wikilink, or name)
   * @param options - Get options
   */
  get(id: string, options?: GetNoteOptions): Promise<Note<T>>;

  /**
   * Search notes that match the schema
   * @param term - Search term
   * @param options - Search options
   */
  search(term: string, options?: SearchOptions): Promise<Note<T>[]>;
}

/**
 * Notes namespace providing CRUD operations for markdown notes
 */
export interface INotesNamespace {
  /**
   * List all notes in the cave
   */
  listAll(): Promise<Note[]>;

  /**
   * Get a note by ID (path, wikilink, or name)
   * @param id - Note identifier
   * @param options - Get options
   */
  get(id: string, options?: GetNoteOptions): Promise<Note>;

  /**
   * Search notes by term (searches in filename and content)
   * @param term - Search term
   * @param options - Search options
   */
  search(term: string, options?: SearchOptions): Promise<Note[]>;

  /**
   * Create a new note
   * @param path - Path for the new note (with or without .md extension)
   * @param content - Note content (without frontmatter)
   * @param frontmatter - Optional frontmatter object
   * @param options - Create options
   */
  create(
    path: string,
    content: string,
    frontmatter?: Record<string, unknown>,
    options?: CreateNoteOptions
  ): Promise<Note>;

  /**
   * Update an existing note
   * @param id - Note identifier
   * @param content - New content
   * @param frontmatter - New frontmatter (replaces existing unless mergeFrontmatter is true)
   * @param options - Update options
   */
  update(
    id: string,
    content: string,
    frontmatter?: Record<string, unknown>,
    options?: UpdateNoteOptions
  ): Promise<Note>;

  /**
   * Delete a note
   * @param id - Note identifier
   */
  delete(id: string): Promise<void>;

  /**
   * Render a note to HTML
   * @param note - Note to render
   * @throws RendererNotConfiguredError if no renderer is configured
   */
  render(note: Note): Promise<RenderResult>;

  /**
   * Get a typed notes namespace with schema validation
   * @param schema - Zod schema for frontmatter validation
   */
  typed<T>(schema: ZodType<T>): ITypedNotesNamespace<T>;
}

/**
 * The main Cave interface providing access to all namespaces
 */
export interface ICave {
  /** Notes namespace for markdown file operations */
  notes: INotesNamespace;
  // Future namespaces:
  // files: IFilesNamespace;
  // bases: IBasesNamespace;
  // canvases: ICanvasesNamespace;
}

