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

// ============================================
// Base Errors
// ============================================

/**
 * Thrown when a base is not found
 */
export class BaseNotFoundError extends PetroglyphError {
  readonly baseId: string;

  constructor(baseId: string) {
    super(`Base not found: ${baseId}`);
    this.name = 'BaseNotFoundError';
    this.baseId = baseId;
  }
}

/**
 * Thrown when multiple bases match an ambiguous identifier
 */
export class AmbiguousBaseError extends PetroglyphError {
  readonly baseId: string;
  readonly matches: string[];

  constructor(baseId: string, matches: string[]) {
    super(
      `Ambiguous base identifier "${baseId}" matches multiple bases: ${matches.join(', ')}. Use a more specific path or the 'nearest' option.`
    );
    this.name = 'AmbiguousBaseError';
    this.baseId = baseId;
    this.matches = matches;
  }
}

/**
 * Thrown when a view is not found in a base
 */
export class ViewNotFoundError extends PetroglyphError {
  readonly viewId: string | number;
  readonly basePath: string;

  constructor(viewId: string | number, basePath: string) {
    super(`View "${viewId}" not found in base: ${basePath}`);
    this.name = 'ViewNotFoundError';
    this.viewId = viewId;
    this.basePath = basePath;
  }
}

/**
 * Thrown when trying to execute a view without a configured view executor
 */
export class ViewExecutorNotConfiguredError extends PetroglyphError {
  constructor() {
    super('View executor is not configured. Pass a viewExecutor to createCave() to enable view execution.');
    this.name = 'ViewExecutorNotConfiguredError';
  }
}

/**
 * Thrown when a base file is invalid or malformed
 */
export class InvalidBaseError extends PetroglyphError {
  readonly basePath: string;
  readonly parseError?: unknown;

  constructor(basePath: string, reason?: string, parseError?: unknown) {
    super(`Invalid base file: ${basePath}${reason ? ` (${reason})` : ''}`);
    this.name = 'InvalidBaseError';
    this.basePath = basePath;
    this.parseError = parseError;
  }
}

/**
 * Thrown when multiple canvases match an ambiguous identifier
 */
export class AmbiguousCanvasError extends PetroglyphError {
  readonly canvasId: string;
  readonly matches: string[];

  constructor(canvasId: string, matches: string[]) {
    super(
      `Ambiguous canvas identifier "${canvasId}" matches multiple canvases: ${matches.join(', ')}. Use a more specific path or the 'nearest' option.`
    );
    this.name = 'AmbiguousCanvasError';
    this.canvasId = canvasId;
    this.matches = matches;
  }
}

/**
 * Thrown when a canvas is not found
 */
export class CanvasNotFoundError extends PetroglyphError {
  readonly canvasId: string;

  constructor(canvasId: string) {
    super(`Canvas not found: ${canvasId}`);
    this.name = 'CanvasNotFoundError';
    this.canvasId = canvasId;
  }
}



/**
 * Thrown when a canvas file is invalid or malformed
 */
export class InvalidCanvasError extends PetroglyphError {
  readonly canvasPath: string;
  readonly parseError?: unknown;

  constructor(canvasPath: string, reason?: string, parseError?: unknown) {
    super(`Invalid canvas file: ${canvasPath}${reason ? ` (${reason})` : ''}`);
    this.name = 'InvalidCanvasError';
    this.canvasPath = canvasPath;
    this.parseError = parseError;
  }
}
