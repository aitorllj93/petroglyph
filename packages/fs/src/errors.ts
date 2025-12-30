/**
 * Base class for all file system errors
 */
export class FileSystemError extends Error {
  constructor(
    message: string,
    public readonly path: string,
    public readonly code: string
  ) {
    super(message);
    this.name = 'FileSystemError';
    // Maintain proper stack trace for where error was thrown (only in V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

/**
 * Thrown when a file or directory is not found
 */
export class FileNotFoundError extends FileSystemError {
  constructor(path: string) {
    super(`File or directory not found: ${path}`, path, 'ENOENT');
    this.name = 'FileNotFoundError';
  }
}

/**
 * Thrown when a file already exists and cannot be overwritten
 */
export class FileExistsError extends FileSystemError {
  constructor(path: string) {
    super(`File or directory already exists: ${path}`, path, 'EEXIST');
    this.name = 'FileExistsError';
  }
}

/**
 * Thrown when attempting to perform a file operation on a directory
 */
export class IsDirectoryError extends FileSystemError {
  constructor(path: string) {
    super(`Path is a directory: ${path}`, path, 'EISDIR');
    this.name = 'IsDirectoryError';
  }
}

/**
 * Thrown when attempting to perform a directory operation on a file
 */
export class NotADirectoryError extends FileSystemError {
  constructor(path: string) {
    super(`Path is not a directory: ${path}`, path, 'ENOTDIR');
    this.name = 'NotADirectoryError';
  }
}

/**
 * Thrown when attempting to remove a non-empty directory without recursive flag
 */
export class DirectoryNotEmptyError extends FileSystemError {
  constructor(path: string) {
    super(`Directory is not empty: ${path}`, path, 'ENOTEMPTY');
    this.name = 'DirectoryNotEmptyError';
  }
}

/**
 * Thrown when a path escapes the base directory (security violation)
 */
export class PathSecurityError extends FileSystemError {
  constructor(path: string) {
    super(`Path escapes base directory: ${path}`, path, 'ESECURITY');
    this.name = 'PathSecurityError';
  }
}

/**
 * Thrown when access to a file or directory is denied
 */
export class PermissionError extends FileSystemError {
  constructor(path: string, operation: string) {
    super(`Permission denied for ${operation}: ${path}`, path, 'EACCES');
    this.name = 'PermissionError';
  }
}

/**
 * Thrown when an invalid path is provided
 */
export class InvalidPathError extends FileSystemError {
  constructor(path: string, reason: string) {
    super(`Invalid path "${path}": ${reason}`, path, 'EINVAL');
    this.name = 'InvalidPathError';
  }
}

