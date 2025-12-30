// Types
export type {
  FileStat,
  DirEntry,
  MkdirOptions,
  RmdirOptions,
  WatchEventType,
  WatchEvent,
  WatchCallback,
  Watcher,
  VirtualFileTree,
  SerializedFileTree,
  IFileSystemAdapter,
} from './types.js';

// Errors
export {
  FileSystemError,
  FileNotFoundError,
  FileExistsError,
  IsDirectoryError,
  NotADirectoryError,
  DirectoryNotEmptyError,
  PathSecurityError,
  PermissionError,
  InvalidPathError,
} from './errors.js';

// Adapters
export { FileSystemAdapter } from './adapters/file-system.js';
export { VirtualFileSystemAdapter } from './adapters/virtual-file-system.js';

// Utilities (exported for advanced usage)
export {
  normalizePath,
  joinPath,
  dirname,
  basename,
  isAbsolute,
  validatePath,
  getParentDirs,
  isParentPath,
  relativePath,
  stringToBytes,
  bytesToString,
  bytesToBase64,
  base64ToBytes,
} from './utils.js';

