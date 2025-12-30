/**
 * File statistics returned by the stat() method
 */
export interface FileStat {
  /** True if this is a regular file */
  isFile: boolean;
  /** True if this is a directory */
  isDirectory: boolean;
  /** Size in bytes (0 for directories) */
  size: number;
  /** Creation timestamp */
  createdAt: Date;
  /** Last modification timestamp */
  modifiedAt: Date;
}

/**
 * Directory entry returned by listDir()
 */
export interface DirEntry {
  /** Name of the file or directory (without path) */
  name: string;
  /** Full path relative to the adapter's base */
  path: string;
  /** True if this is a regular file */
  isFile: boolean;
  /** True if this is a directory */
  isDirectory: boolean;
}

/**
 * Options for mkdir()
 */
export interface MkdirOptions {
  /** If true, create parent directories as needed */
  recursive?: boolean;
}

/**
 * Options for rmdir()
 */
export interface RmdirOptions {
  /** If true, remove directory contents recursively */
  recursive?: boolean;
}

/**
 * Type of file system watch event
 */
export type WatchEventType = 'create' | 'modify' | 'delete';

/**
 * Event emitted by the file watcher
 */
export interface WatchEvent {
  /** Type of change that occurred */
  type: WatchEventType;
  /** Path of the affected file or directory */
  path: string;
}

/**
 * Callback function for watch events
 */
export type WatchCallback = (event: WatchEvent) => void;

/**
 * Handle returned by watch() to control the watcher
 */
export interface Watcher {
  /** Stop watching for changes */
  close(): void;
}

/**
 * Represents a virtual file tree structure for VirtualFileSystem.
 * Keys are file/directory names, values are:
 * - string: text file content
 * - Uint8Array: binary file content
 * - VirtualFileTree: nested directory
 */
export interface VirtualFileTree {
  [key: string]: string | Uint8Array | VirtualFileTree;
}

/**
 * Serializable version of VirtualFileTree for export/import.
 * Binary content is stored as base64 strings.
 */
export interface SerializedFileTree {
  [key: string]: string | SerializedFileTree;
}

/**
 * Options for file system adapters
 */
export interface FileSystemOptions {
  /** Glob patterns to ignore when listing directories */
  ignore?: string[];
}

/**
 * Interface that all file system adapters must implement.
 * Provides a unified API for file system operations.
 */
export interface IFileSystem {
  /**
   * Read a file as binary data
   * @param path - Path to the file (relative to base)
   * @throws FileNotFoundError if file doesn't exist
   */
  readFile(path: string): Promise<Uint8Array>;

  /**
   * Read a file as UTF-8 text
   * @param path - Path to the file (relative to base)
   * @throws FileNotFoundError if file doesn't exist
   */
  readTextFile(path: string): Promise<string>;

  /**
   * Write binary data to a file
   * @param path - Path to the file (relative to base)
   * @param content - Binary content to write
   */
  writeFile(path: string, content: Uint8Array): Promise<void>;

  /**
   * Write UTF-8 text to a file
   * @param path - Path to the file (relative to base)
   * @param content - Text content to write
   */
  writeTextFile(path: string, content: string): Promise<void>;

  /**
   * Delete a file
   * @param path - Path to the file (relative to base)
   * @throws FileNotFoundError if file doesn't exist
   */
  deleteFile(path: string): Promise<void>;

  /**
   * Check if a file or directory exists
   * @param path - Path to check (relative to base)
   */
  exists(path: string): Promise<boolean>;

  /**
   * Get file or directory statistics
   * @param path - Path to the file or directory (relative to base)
   * @throws FileNotFoundError if path doesn't exist
   */
  stat(path: string): Promise<FileStat>;

  /**
   * List contents of a directory
   * @param path - Path to the directory (relative to base)
   * @throws FileNotFoundError if directory doesn't exist
   * @throws NotADirectoryError if path is not a directory
   */
  listDir(path: string): Promise<DirEntry[]>;

  /**
   * Create a directory
   * @param path - Path to the directory (relative to base)
   * @param options - Creation options
   */
  mkdir(path: string, options?: MkdirOptions): Promise<void>;

  /**
   * Remove a directory
   * @param path - Path to the directory (relative to base)
   * @param options - Removal options
   * @throws FileNotFoundError if directory doesn't exist
   * @throws DirectoryNotEmptyError if not recursive and directory has contents
   */
  rmdir(path: string, options?: RmdirOptions): Promise<void>;

  /**
   * Copy a file to a new location
   * @param src - Source file path (relative to base)
   * @param dest - Destination file path (relative to base)
   * @throws FileNotFoundError if source doesn't exist
   */
  copyFile(src: string, dest: string): Promise<void>;

  /**
   * Move a file to a new location
   * @param src - Source file path (relative to base)
   * @param dest - Destination file path (relative to base)
   * @throws FileNotFoundError if source doesn't exist
   */
  moveFile(src: string, dest: string): Promise<void>;

  /**
   * Watch a path for changes
   * @param path - Path to watch (relative to base)
   * @param callback - Function to call when changes occur
   * @returns Watcher handle to stop watching
   */
  watch(path: string, callback: WatchCallback): Watcher;
}

