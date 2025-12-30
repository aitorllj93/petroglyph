/**
 * Base error class for all Petroglyph core errors
 */
export class PetroglyphError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PetroglyphError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Thrown when a note is not found
 */
export class NoteNotFoundError extends PetroglyphError {
  readonly noteId: string;

  constructor(noteId: string) {
    super(`Note not found: ${noteId}`);
    this.name = 'NoteNotFoundError';
    this.noteId = noteId;
  }
}

/**
 * Thrown when a note already exists and overwrite is not enabled
 */
export class NoteExistsError extends PetroglyphError {
  readonly notePath: string;

  constructor(notePath: string) {
    super(`Note already exists: ${notePath}`);
    this.name = 'NoteExistsError';
    this.notePath = notePath;
  }
}

/**
 * Thrown when frontmatter parsing or validation fails
 */
export class InvalidFrontmatterError extends PetroglyphError {
  readonly rawFrontmatter?: string;
  readonly validationErrors?: unknown;

  constructor(message: string, rawFrontmatter?: string, validationErrors?: unknown) {
    super(message);
    this.name = 'InvalidFrontmatterError';
    this.rawFrontmatter = rawFrontmatter;
    this.validationErrors = validationErrors;
  }
}

/**
 * Thrown when trying to render without a configured renderer
 */
export class RendererNotConfiguredError extends PetroglyphError {
  constructor() {
    super('Renderer is not configured. Pass a renderer to createCave() to enable rendering.');
    this.name = 'RendererNotConfiguredError';
  }
}

/**
 * Thrown when an invalid note path is provided
 */
export class InvalidNotePathError extends PetroglyphError {
  readonly path: string;

  constructor(path: string, reason?: string) {
    super(`Invalid note path: ${path}${reason ? ` (${reason})` : ''}`);
    this.name = 'InvalidNotePathError';
    this.path = path;
  }
}

/**
 * Thrown when multiple notes match an ambiguous identifier
 */
export class AmbiguousNoteError extends PetroglyphError {
  readonly noteId: string;
  readonly matches: string[];

  constructor(noteId: string, matches: string[]) {
    super(
      `Ambiguous note identifier "${noteId}" matches multiple notes: ${matches.join(', ')}. Use a more specific path or the 'nearest' option.`
    );
    this.name = 'AmbiguousNoteError';
    this.noteId = noteId;
    this.matches = matches;
  }
}

// ============================================
// File Errors
// ============================================

/**
 * Thrown when a file is not found
 */
export class FileNotFoundError extends PetroglyphError {
  readonly fileId: string;

  constructor(fileId: string) {
    super(`File not found: ${fileId}`);
    this.name = 'FileNotFoundError';
    this.fileId = fileId;
  }
}

/**
 * Thrown when a file already exists and overwrite is not enabled
 */
export class FileExistsError extends PetroglyphError {
  readonly filePath: string;

  constructor(filePath: string) {
    super(`File already exists: ${filePath}`);
    this.name = 'FileExistsError';
    this.filePath = filePath;
  }
}

/**
 * Thrown when multiple files match an ambiguous identifier
 */
export class AmbiguousFileError extends PetroglyphError {
  readonly fileId: string;
  readonly matches: string[];

  constructor(fileId: string, matches: string[]) {
    super(
      `Ambiguous file identifier "${fileId}" matches multiple files: ${matches.join(', ')}. Use a more specific path or the 'nearest' option.`
    );
    this.name = 'AmbiguousFileError';
    this.fileId = fileId;
    this.matches = matches;
  }
}

