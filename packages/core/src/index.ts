// Main API
export { createCave } from './cave';

// Types
export type {
  Note,
  CaveOptions,
  GetNoteOptions,
  SearchOptions,
  CreateNoteOptions,
  UpdateNoteOptions,
  ICave,
  INotesNamespace,
  ITypedNotesNamespace,
  // Pagination types
  PaginationOptions,
  PaginatedResult,
  // Search result types
  SearchMatch,
  NoteSearchResult,
  // Metadata types
  Position,
  Link,
  Embed,
  Tag,
  Heading,
  Footnote,
  FootnoteRef,
  ReferenceLink,
  ListItem,
  Block,
  Section,
  NoteMetadata,
  // File types
  CaveFile,
  FileMetadata,
  BasicFileMetadata,
  IFilesNamespace,
  IMetadataExtractor,
  GetFileOptions,
  FileSearchOptions,
  FileSearchMatch,
  FileSearchResult,
  FileContent,
  // Base types
  Base,
  BaseView,
  BaseViewType,
  BaseFilter,
  BaseFilterGroup,
  BaseGroupBy,
  BaseSort,
  BaseProperty,
  TableView,
  CardsView,
  MapView,
  KanbanView,
  MiniCalendarView,
  CalendarView,
  CalendarOptions,
  ViewData,
  IBasesNamespace,
  IViewExecutor,
  GetBaseOptions,
  BaseSearchOptions,
  BaseSearchMatch,
  BaseSearchResult,
} from './types';

// Errors
export {
  PetroglyphError,
  NoteNotFoundError,
  NoteExistsError,
  InvalidFrontmatterError,
  RendererNotConfiguredError,
  InvalidNotePathError,
  AmbiguousNoteError,
  // File errors
  FileNotFoundError,
  FileExistsError,
  AmbiguousFileError,
  // Base errors
  BaseNotFoundError,
  AmbiguousBaseError,
  ViewNotFoundError,
  ViewExecutorNotConfiguredError,
  InvalidBaseError,
} from './errors';

// Utilities (exported for advanced usage)
export {
  parseFrontmatter,
  serializeFrontmatter,
  parseNoteId,
  normalizePath,
  // File utilities
  getExtension,
  getMimeType,
  isTextFile,
  getFileType,
  // Base utilities
  isBaseFile,
  getBaseName,
  normalizeBasePath,
  parseBaseYaml,
  getViewByNameOrIndex,
  isTableView,
  isCardsView,
  isMapView,
  isKanbanView,
  isMiniCalendarView,
  isCalendarView,
} from './utils';

