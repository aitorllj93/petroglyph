import type { IFileSystem } from '@petroglyph/fs';
import type { IRenderer, RenderResult } from '@petroglyph/renderer';
import type { ISearchEngine } from '@petroglyph/search';
import type { Base, ViewData, IViewExecutor } from '@petroglyph/bases';
import { Canvas } from '@petroglyph/canvases';

import type { ZodType } from 'zod';
import { TypedNotesNamespaceOptions } from './namespaces/typed-notes';

// ============================================
// Metadata Types
// ============================================

/**
 * Position information for located elements
 */
export interface Position {
  /** Line number (1-indexed) */
  line: number;
  /** Column number (1-indexed) */
  column: number;
  /** Character offset from start of content */
  offset: number;
}

/**
 * A link found in the note (WikiLink or Markdown link)
 */
export interface Link {
  /** Original text of the link */
  original: string;
  /** Target path or URL */
  target: string;
  /** Display text (alias) if provided */
  displayText?: string;
  /** Type of link */
  type: 'wikilink' | 'markdown' | 'url';
  /** Whether this links to a heading (contains #) */
  hasHeading: boolean;
  /** The heading portion if present (after #) */
  heading?: string;
  /** Whether this links to a block (contains ^) */
  hasBlock: boolean;
  /** The block ID if present (after ^) */
  blockId?: string;
  /** Position in content */
  position: Position;
}

/**
 * An embedded element in the note
 */
export interface Embed {
  /** Original text of the embed */
  original: string;
  /** Target path */
  target: string;
  /** Display text (alias) if provided */
  displayText?: string;
  /** Type of embedded content */
  type: 'image' | 'audio' | 'video' | 'pdf' | 'note';
  /** Whether this embeds a specific heading */
  hasHeading: boolean;
  /** The heading portion if present */
  heading?: string;
  /** Whether this embeds a specific block */
  hasBlock: boolean;
  /** The block ID if present */
  blockId?: string;
  /** Position in content */
  position: Position;
}

/**
 * A tag found in the note
 */
export interface Tag {
  /** Original text including # */
  original: string;
  /** Tag name without # */
  tag: string;
  /** Position in content */
  position: Position;
}

/**
 * A heading in the note
 */
export interface Heading {
  /** Heading level (1-6) */
  level: number;
  /** Heading text content */
  text: string;
  /** Position in content */
  position: Position;
}

/**
 * A footnote definition
 */
export interface Footnote {
  /** Footnote identifier (e.g., "1" for [^1]) */
  id: string;
  /** Footnote content */
  content: string;
  /** Position in content */
  position: Position;
}

/**
 * A footnote reference in the text
 */
export interface FootnoteRef {
  /** Footnote identifier being referenced */
  id: string;
  /** Position in content */
  position: Position;
}

/**
 * A reference-style link definition
 */
export interface ReferenceLink {
  /** Reference identifier */
  id: string;
  /** URL the reference points to */
  url: string;
  /** Optional title */
  title?: string;
  /** Position in content */
  position: Position;
}

/**
 * A list item in the note
 */
export interface ListItem {
  /** The text content of the list item */
  text: string;
  /** Whether this is an ordered list item */
  ordered: boolean;
  /** Item number for ordered lists */
  order?: number;
  /** Nesting level (0 = top level) */
  level: number;
  /** Whether this is a task list item */
  isTask: boolean;
  /** Whether the task is completed (for task items) */
  isCompleted?: boolean;
  /** Position in content */
  position: Position;
}

/**
 * A block with an Obsidian block ID
 */
export interface Block {
  /** Block ID (text after ^) */
  id: string;
  /** The content of the block */
  content: string;
  /** Position in content */
  position: Position;
}

/**
 * A section of the document (divided by headings)
 */
export interface Section {
  /** Section heading (null for content before first heading) */
  heading: Heading | null;
  /** Section content (including the heading line) */
  content: string;
  /** Child sections (nested headings) */
  children: Section[];
  /** Start line (1-indexed) */
  startLine: number;
  /** End line (1-indexed, inclusive) */
  endLine: number;
}

/**
 * Complete metadata extracted from a note
 */
export interface NoteMetadata {
  /** WikiLinks and Markdown links found in content */
  links: Link[];
  /** Embedded content (![[...]]) */
  embeds: Embed[];
  /** Tags found in content (#tag) */
  tags: Tag[];
  /** Headings in the document */
  headings: Heading[];
  /** Footnote definitions */
  footnotes: Footnote[];
  /** Footnote references in text */
  footnoteRefs: FootnoteRef[];
  /** Reference-style link definitions */
  referenceLinks: ReferenceLink[];
  /** List items */
  listItems: ListItem[];
  /** Blocks with IDs (^block-id) */
  blocks: Block[];
  /** Document sections (divided by headings) */
  sections: Section[];
  /** Links found in frontmatter properties */
  frontmatterLinks: Link[];
}

// ============================================
// Note Types
// ============================================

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
  /** Extracted metadata (links, embeds, tags, headings, etc.) */
  metadata: NoteMetadata;
  /** Whether this note is persisted in the Vault or not */
  persisted: boolean;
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

// ============================================
// Pagination Types
// ============================================

/**
 * Options for pagination (supports both offset-based and cursor-based)
 */
export interface PaginationOptions {
  /**
   * Number of items to skip (offset-based pagination)
   * Ignored if cursor is provided
   */
  offset?: number;
  /**
   * Maximum number of items to return
   * When undefined, returns all items from the offset
   */
  limit?: number;
  /**
   * Opaque cursor token for cursor-based pagination
   * Takes precedence over offset if both are provided
   */
  cursor?: string;
}

/**
 * Paginated result containing items and pagination metadata
 */
export interface PaginatedResult<T> {
  /** The items for the current page */
  items: T[];
  /** Total number of items across all pages */
  total: number;
  /** Whether there are more items after this page */
  hasMore: boolean;
  /** Cursor token for fetching the next page (only present if hasMore is true) */
  nextCursor?: string;
}

// ============================================
// Filter Options & Results
// ============================================
export interface NoteSimpleFilter<T = Record<string, unknown>> {
  /** Filter by note path */
  path?: string;
  /** Filter by note name */
  name?: string;
  /** Filter by note content */
  content?: string;
  /** Filter by note frontmatter */
  frontmatter?: Partial<T>;
}

export interface NoteGroupFilter<T = Record<string, unknown>> {
  and?: (NoteSimpleFilter<T>|NoteGroupFilter<T>)[];
  or?: (NoteSimpleFilter<T>|NoteGroupFilter<T>)[];
  not?: (NoteSimpleFilter<T>|NoteGroupFilter<T>);
}

export type NoteFilter<T = Record<string, unknown>> = NoteSimpleFilter<T> | NoteGroupFilter<T>;

// ============================================
// Search Options & Results
// ============================================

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
 * A match location within the note content or filename
 */
export interface SearchMatch {
  /** The matching text snippet */
  text: string;
  /** Start index in the source text */
  start: number;
  /** End index in the source text */
  end: number;
  /** Where the match was found */
  field: 'content' | 'filename';
}

/**
 * A note wrapped with search result metadata
 */
export interface NoteSearchResult<T = Record<string, unknown>> {
  /** The matched note */
  note: Note<T>;
  /** BM25 relevance score (1.0 when search engine is not available) */
  score: number;
  /** Text matches for the search term */
  matches: SearchMatch[];
}

/**
 * Options for creating a note
 */
export interface CreateNoteOptions {
  /** Whether to overwrite if the note already exists */
  overwrite?: boolean;
}

/**
 * Options for upserting a note
 */
export interface UpsertNoteOptions {
  /** If true, merge frontmatter with existing instead of replacing */
  mergeFrontmatter?: boolean;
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
  fileSystem: IFileSystem;
  /** Optional renderer for converting markdown to HTML */
  renderer?: IRenderer;
  /** Optional search engine for full-text search */
  searchEngine?: ISearchEngine;
  /** Optional view executor for executing base views */
  viewExecutor?: IViewExecutor;
  /**
   * Automatically refresh the note index when notes are created or deleted.
   * When false (default), you must call cave.refresh() manually after external changes.
   * When true, the index updates automatically after cave.notes.create() and cave.notes.delete().
   * @default false
   */
  autoRefresh?: boolean;
  /**
   * Optional metadata extractors for extracting extended metadata from files.
   * Each extractor can support specific file types and provide custom metadata.
   */
  metadataExtractors?: IMetadataExtractor[];
}

/**
 * Typed notes namespace with schema validation
 */
export interface ITypedNotesNamespace<T> {
  /**
   * List all notes that match the schema
   * @param options - Pagination options
   */
  listAll(options?: PaginationOptions): Promise<PaginatedResult<Note<T>>>;

  /**
   * Get a note by ID, validating against the schema
   * @param id - Note identifier (path, wikilink, or name)
   * @param options - Get options
   */
  get(id: string, options?: GetNoteOptions): Promise<Note<T>>;

  /**
   * Filter notes that match the schema
   * @param filter - Filter object
   * @returns Filtered notes
   */
  filter(filter: NoteFilter<T>): Promise<Note<T>[]>;

  /**
   * Search notes that match the schema
   * @param term - Search term
   * @param options - Search and pagination options
   * @returns Paginated search results with score and matches
   */
  search(
    term: string,
    options?: SearchOptions & PaginationOptions
  ): Promise<PaginatedResult<NoteSearchResult<T>>>;
}

/**
 * Notes namespace providing CRUD operations for markdown notes
 */
export interface INotesNamespace {
  /**
   * List all notes in the cave
   * @param options - Pagination options
   */
  listAll(options?: PaginationOptions): Promise<PaginatedResult<Note>>;

  /**
   * Get a note by ID (path, wikilink, or name)
   * @param id - Note identifier
   * @param options - Get options
   */
  get(id: string, options?: GetNoteOptions): Promise<Note>;

  /**
   * Filter notes by a filter object
   * @param filter - Filter object
   * @returns Filtered notes
   */
  filter<T = Record<string, unknown>>(filter: NoteFilter<T>): Promise<Note<T>[]>;

  /**
   * Search notes by term (searches in filename and content)
   * @param term - Search term
   * @param options - Search and pagination options
   * @returns Paginated search results with score and matches
   */
  search(
    term: string,
    options?: SearchOptions & PaginationOptions
  ): Promise<PaginatedResult<NoteSearchResult>>;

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
   * Upsert a note
   * @param path - Path for the note (with or without .md extension)
   * @param content - Note content (without frontmatter)
   * @param frontmatter - Optional frontmatter object
   * @param options - Upsert options
   */
  upsert(
    id: string,
    content: string,
    frontmatter?: Record<string, unknown>,
    options?: UpsertNoteOptions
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
   * Patch a note
   * @param id - Note identifier
   * @param content - New content
   * @param frontmatter - New frontmatter (replaces existing unless mergeFrontmatter is true)
   * @param options - Update options
   */
  patch(
    id: string,
    content: string,
    frontmatter?: Record<string, unknown>,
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
  typed<T>(schema?: ZodType<T>, options?: TypedNotesNamespaceOptions<T>): ITypedNotesNamespace<T>;
}

// ============================================
// File Types
// ============================================

/**
 * Represents a non-markdown file in the cave (PDFs, images, etc.)
 */
export interface CaveFile {
  /** Unique identifier - relative path from cave root */
  id: string;
  /** Name with extension: "document.pdf" */
  name: string;
  /** Full path relative to cave root */
  path: string;
  /** File extension without dot: "pdf", "png", etc. */
  extension: string;
  /** MIME type: "application/pdf", "image/png", etc. */
  mimeType: string;
  /** File size in bytes */
  size: number;
  /** File creation timestamp */
  createdAt: Date;
  /** File modification timestamp */
  modifiedAt: Date;
  /** Extracted metadata */
  metadata: FileMetadata;
}

/**
 * Basic metadata that can be extracted without external dependencies
 */
export interface BasicFileMetadata {
  /** Image width in pixels (for images) */
  width?: number;
  /** Image height in pixels (for images) */
  height?: number;
  /** Duration in seconds (for audio/video) */
  duration?: number;
  /** Number of pages (for PDFs) */
  pages?: number;
}

/**
 * Complete file metadata including basic and extended data
 */
export interface FileMetadata {
  /** Basic metadata extracted from file */
  basic: BasicFileMetadata;
  /** Extended metadata from custom extractors */
  extended?: Record<string, unknown>;
}

/**
 * Interface for custom metadata extractors
 */
export interface IMetadataExtractor {
  /**
   * Check if this extractor supports a given file extension
   * @param extension - File extension without dot
   */
  supports(extension: string): boolean;

  /**
   * Extract metadata from a file
   * @param path - File path
   * @param content - File content as binary
   */
  extract(path: string, content: Uint8Array): Promise<Record<string, unknown>>;
}

/**
 * Options for getting a file
 */
export interface GetFileOptions {
  /**
   * Reference file path for nearest resolution.
   * When provided, resolves ambiguous file names relative to this path.
   */
  nearest?: string;
}

/**
 * Options for searching files
 */
export interface FileSearchOptions {
  /** Search only in filenames */
  filenameOnly?: boolean;
  /** Search only in path */
  pathOnly?: boolean;
  /** Case-sensitive search (default: false) */
  caseSensitive?: boolean;
  /** Filter by file extension(s) */
  extensions?: string[];
}

/**
 * A match location within the file name or path
 */
export interface FileSearchMatch {
  /** The matching text snippet */
  text: string;
  /** Start index in the source text */
  start: number;
  /** End index in the source text */
  end: number;
  /** Where the match was found */
  field: 'filename' | 'path' | 'metadata';
}

/**
 * A file wrapped with search result metadata
 */
export interface FileSearchResult {
  /** The matched file */
  file: CaveFile;
  /** Relevance score (1.0 for simple matching) */
  score: number;
  /** Text matches for the search term */
  matches: FileSearchMatch[];
}

/**
 * Content result from reading a file
 */
export interface FileContent {
  /** Binary content */
  data: Uint8Array;
  /** Text content (only for text files) */
  text?: string;
  /** Whether the file is a text file */
  isText: boolean;
}

/**
 * Files namespace providing operations for non-markdown files
 */
export interface IFilesNamespace {
  /**
   * List all non-markdown files in the cave
   * @param options - Pagination options
   */
  listAll(options?: PaginationOptions): Promise<PaginatedResult<CaveFile>>;

  /**
   * Get a file by ID (path or name)
   * @param id - File identifier
   * @param options - Get options
   */
  get(id: string, options?: GetFileOptions): Promise<CaveFile>;

  /**
   * Search files by term (searches in filename, path, and metadata)
   * @param term - Search term
   * @param options - Search and pagination options
   * @returns Paginated search results with score and matches
   */
  search(
    term: string,
    options?: FileSearchOptions & PaginationOptions
  ): Promise<PaginatedResult<FileSearchResult>>;

  /**
   * Get file content as a stream (for large files)
   * @param file - File to stream
   * @returns ReadableStream of file content
   */
  stream(file: CaveFile): Promise<ReadableStream<Uint8Array>>;

  /**
   * Get file content
   * @param file - File to read
   * @returns File content with binary data and optional text
   */
  content(file: CaveFile): Promise<FileContent>;

  /**
   * Delete a file
   * @param id - File identifier
   */
  delete(id: string): Promise<void>;

  /**
   * Copy a file to a new location
   * @param id - Source file identifier
   * @param dest - Destination path
   * @returns The copied file
   */
  copy(id: string, dest: string): Promise<CaveFile>;

  /**
   * Move a file to a new location
   * @param id - Source file identifier
   * @param dest - Destination path
   * @returns The moved file
   */
  move(id: string, dest: string): Promise<CaveFile>;
}

/**
 * Options for getting a base
 */
export interface GetBaseOptions {
  /**
   * Reference path for nearest resolution.
   * When provided, resolves ambiguous base names relative to this path.
   */
  nearest?: string;
}

/**
 * Options for searching bases
 */
export interface BaseSearchOptions {
  /** Search only in filenames */
  filenameOnly?: boolean;
  /** Search only in path */
  pathOnly?: boolean;
  /** Case-sensitive search (default: false) */
  caseSensitive?: boolean;
}

/**
 * A match location within the base name or path
 */
export interface BaseSearchMatch {
  /** The matching text snippet */
  text: string;
  /** Start index in the source text */
  start: number;
  /** End index in the source text */
  end: number;
  /** Where the match was found */
  field: 'filename' | 'path';
}

/**
 * A base wrapped with search result metadata
 */
export interface BaseSearchResult {
  /** The matched base */
  base: Base;
  /** Relevance score (1.0 for simple matching) */
  score: number;
  /** Text matches for the search term */
  matches: BaseSearchMatch[];
}

/**
 * Bases namespace providing operations for Obsidian Base files
 */
export interface IBasesNamespace {
  /**
   * List all bases in the cave
   * @param options - Pagination options
   */
  listAll(options?: PaginationOptions): Promise<PaginatedResult<Base>>;

  /**
   * Get a base by ID (path or name)
   * @param id - Base identifier
   * @param options - Get options
   */
  get(id: string, options?: GetBaseOptions): Promise<Base>;

  /**
   * Search bases by term (searches in filename and path)
   * @param term - Search term
   * @param options - Search and pagination options
   * @returns Paginated search results with score and matches
   */
  search(
    term: string,
    options?: BaseSearchOptions & PaginationOptions
  ): Promise<PaginatedResult<BaseSearchResult>>;

  /**
   * Execute a view from a base
   * @param base - The base containing the view
   * @param viewId - View name or index (0-based)
   * @returns The view data with items
   * @throws ViewNotFoundError if view doesn't exist
   * @throws ViewExecutorNotConfiguredError if no executor is configured
   */
  executeView<T = Record<string, unknown>>(base: Base, viewId: string | number): Promise<ViewData<T>>;
}

export interface GetCanvasOptions {
  /**
   * Reference path for nearest resolution.
   * When provided, resolves ambiguous canvas names relative to this path.
   */
  nearest?: string;
}

export interface CanvasSearchOptions {
  /** Search only in filenames */
  filenameOnly?: boolean;
  /** Search only in path */
  pathOnly?: boolean;
  /** Case-sensitive search (default: false) */
  caseSensitive?: boolean;
}

export interface CanvasSearchMatch {
  /** The matching text snippet */
  text: string;
  /** Start index in the source text */
  start: number;
  /** End index in the source text */
  end: number;
  /** Where the match was found */
  field: 'filename' | 'path';
}

export interface CanvasSearchResult {
  /** The matched canvas */
  canvas: Canvas;
  /** Relevance score (1.0 for simple matching) */
  score: number;
  /** Text matches for the search term */
  matches: CanvasSearchMatch[];
}

export interface ICanvasesNamespace {
  /**
   * List all canvases in the cave
   * @param options - Pagination options
   */
  listAll(options?: PaginationOptions): Promise<PaginatedResult<Canvas>>;

  /**
   * Get a canvas by ID (path or name)
   * @param id - Canvas identifier
   * @param options - Get options
   */
  get(id: string, options?: GetCanvasOptions): Promise<Canvas>;

  /**
   * Search canvases by term (searches in filename and path)
   * @param term - Search term
   * @param options - Search and pagination options
   * @returns Paginated search results with score and matches
   */
  search(term: string, options?: CanvasSearchOptions & PaginationOptions): Promise<PaginatedResult<CanvasSearchResult>>;
}

// ============================================
// Tree Types
// ============================================

/**
 * A node in the nested tree structure
 */
export interface TreeNode {
  /** Name of the file or directory */
  name: string;
  /** Full path relative to cave root */
  path: string;
  /** Type of entry */
  type: 'file' | 'directory';
  /** Child nodes (only for directories) */
  children?: TreeNode[];
}

/**
 * A flat entry representing a file or directory with depth information
 */
export interface FlatTreeEntry {
  /** Name of the file or directory */
  name: string;
  /** Full path relative to cave root */
  path: string;
  /** Type of entry */
  type: 'file' | 'directory';
  /** Nesting depth (0 = root level) */
  depth: number;
  /** Path of the parent directory (null for root entries) */
  parentPath: string | null;
}

/**
 * Options for tree operations
 */
export interface TreeOptions {
  /**
   * Starting path for the tree (relative to cave root).
   * If not provided, starts from the root.
   */
  path?: string;
  /**
   * Filter files by extensions (without dot).
   * Directories are always included when they contain matching files.
   * @example ['md', 'pdf']
   */
  extensions?: string[];
  /**
   * Maximum depth to traverse.
   * 0 = only the starting directory contents
   * undefined = no limit
   */
  maxDepth?: number;
}

/**
 * Tree namespace providing directory tree operations
 */
export interface ITreeNamespace {
  /**
   * Get the cave structure as a nested tree
   * @param options - Tree options
   * @returns Root node with nested children
   */
  nested(options?: TreeOptions): Promise<TreeNode>;

  /**
   * Get the cave structure as a flat list
   * @param options - Tree options
   * @returns Array of entries with depth information
   */
  flat(options?: TreeOptions): Promise<FlatTreeEntry[]>;
}

// ============================================
// Graph Types
// ============================================

/**
 * A node in the graph representing a note
 */
export interface GraphNode {
  /** Unique identifier - path of the note */
  id: string;
  /** Name without extension */
  name: string;
  /** Full path relative to cave root */
  path: string;
  /** Whether the note exists (false for unresolved links) */
  exists: boolean;
}

/**
 * An edge in the graph representing a link between notes
 */
export interface GraphEdge {
  /** Source node ID (the note containing the link) */
  source: string;
  /** Target node ID (the note being linked to) */
  target: string;
  /** Type of link that created this edge */
  type: 'wikilink' | 'markdown' | 'embed' | 'frontmatter';
}

/**
 * A graph structure containing nodes and edges
 */
export interface Graph {
  /** All nodes in the graph */
  nodes: GraphNode[];
  /** All edges in the graph */
  edges: GraphEdge[];
}

/**
 * Options for generating a graph
 */
export interface GraphOptions {
  /**
   * Include nodes for unresolved links (notes that don't exist).
   * When true, creates nodes with exists: false for broken links.
   * @default false
   */
  includeUnresolved?: boolean;
}

/**
 * Options for generating a partial graph from a starting note
 */
export interface PartialGraphOptions extends GraphOptions {
  /**
   * Depth of connections to include.
   * 1 = only direct links from the starting note
   * 2 = direct links + links from those notes
   * etc.
   * @default 1
   */
  depth?: number;
}

/**
 * Graph namespace providing graph operations for note connections
 */
export interface IGraphNamespace {
  /**
   * Generate a full graph of all notes and their connections
   * @param options - Graph options
   * @returns Graph with all nodes and edges
   */
  full(options?: GraphOptions): Promise<Graph>;

  /**
   * Generate a partial graph starting from a specific note
   * @param noteId - Starting note identifier (path, wikilink, or name)
   * @param options - Partial graph options including depth
   * @returns Graph with nodes reachable within the specified depth
   */
  partial(noteId: string, options?: PartialGraphOptions): Promise<Graph>;
}

/**
 * The main Cave interface providing access to all namespaces
 */
export interface ICave {
  /** Notes namespace for markdown file operations */
  notes: INotesNamespace;

  /** Files namespace for non-markdown file operations */
  files: IFilesNamespace;

  /** Bases namespace for Obsidian Base file operations */
  bases: IBasesNamespace;

  /** Canvases namespace for Obsidian Canvas file operations */
  canvases: ICanvasesNamespace;

  /** Tree namespace for directory tree operations */
  tree: ITreeNamespace;

  /** Graph namespace for note connection graph operations */
  graph: IGraphNamespace;

  /**
   * Refresh the internal note index.
   * Call this after adding/removing notes outside of the Cave API.
   */
  refresh(): Promise<void>;
}

