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
} from './errors';

// Utilities (exported for advanced usage)
export {
  parseFrontmatter,
  serializeFrontmatter,
  parseNoteId,
  normalizePath,
} from './utils';

