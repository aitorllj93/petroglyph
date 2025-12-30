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
  FileSystemOptions,
  IFileSystem as IFileSystem,
} from './types';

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
} from './errors';

// Adapters
export { LocalFileSystem } from './adapters/file-system';
export { VirtualFileSystem } from './adapters/virtual-file-system';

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
  matchesIgnorePattern,
} from './utils';

