import type {
  IFileSystem,
  FileStat,
  DirEntry,
  MkdirOptions,
  RmdirOptions,
  WatchCallback,
  Watcher,
  WatchEventType,
  VirtualFileTree,
  SerializedFileTree,
  FileSystemOptions,
} from '../types';
import {
  FileNotFoundError,
  FileExistsError,
  IsDirectoryError,
  NotADirectoryError,
  DirectoryNotEmptyError,
} from '../errors';
import {
  validatePath,
  normalizePath,
  joinPath,
  dirname,
  basename,
  getParentDirs,
  isParentPath,
  stringToBytes,
  bytesToString,
  bytesToBase64,
  base64ToBytes,
  matchesIgnorePattern,
} from '../utils';

interface FileEntry {
  content: Uint8Array;
  createdAt: Date;
  modifiedAt: Date;
}

interface WatcherEntry {
  path: string;
  callback: WatchCallback;
}

/**
 * Virtual file system adapter that stores files in memory.
 * Useful for testing and scenarios where persistent storage is not needed.
 */
export class VirtualFileSystem implements IFileSystem {
  private files: Map<string, FileEntry> = new Map();
  private directories: Set<string> = new Set(['.']); // Root always exists
  private watchers: Set<WatcherEntry> = new Set();
  private readonly ignorePatterns: string[];

  /**
   * Create a new VirtualFileSystem
   * @param initialFiles - Optional initial file tree to populate
   * @param options - Optional configuration options
   */
  constructor(initialFiles?: VirtualFileTree, options?: FileSystemOptions) {
    this.ignorePatterns = options?.ignore ?? [];
    if (initialFiles) {
      this.importTree('', initialFiles);
    }
  }

  /**
   * Import a file tree recursively
   */
  private importTree(basePath: string, tree: VirtualFileTree): void {
    for (const [name, value] of Object.entries(tree)) {
      const path = basePath ? joinPath(basePath, name) : name;

      if (value instanceof Uint8Array) {
        // Binary file
        this.files.set(path, {
          content: value,
          createdAt: new Date(),
          modifiedAt: new Date(),
        });
        // Ensure parent directories exist
        for (const dir of getParentDirs(path)) {
          this.directories.add(dir);
        }
      } else if (typeof value === 'string') {
        // Text file
        this.files.set(path, {
          content: stringToBytes(value),
          createdAt: new Date(),
          modifiedAt: new Date(),
        });
        // Ensure parent directories exist
        for (const dir of getParentDirs(path)) {
          this.directories.add(dir);
        }
      } else {
        // Directory with contents
        this.directories.add(path);
        this.importTree(path, value);
      }
    }
  }

  /**
   * Emit a watch event to all relevant watchers
   */
  private emitWatchEvent(type: WatchEventType, path: string): void {
    for (const watcher of this.watchers) {
      // Check if the changed path is under the watched path
      if (isParentPath(watcher.path, path) || watcher.path === path) {
        watcher.callback({ type, path });
      }
    }
  }

  async readFile(path: string): Promise<Uint8Array> {
    const normalized = validatePath(path);

    if (this.directories.has(normalized)) {
      throw new IsDirectoryError(path);
    }

    const entry = this.files.get(normalized);
    if (!entry) {
      throw new FileNotFoundError(path);
    }

    // Return a copy to prevent external mutations
    return new Uint8Array(entry.content);
  }

  async readTextFile(path: string): Promise<string> {
    const bytes = await this.readFile(path);
    return bytesToString(bytes);
  }

  async writeFile(path: string, content: Uint8Array): Promise<void> {
    const normalized = validatePath(path);

    if (this.directories.has(normalized)) {
      throw new IsDirectoryError(path);
    }

    // Ensure parent directories exist
    for (const dir of getParentDirs(normalized)) {
      this.directories.add(dir);
    }

    const isNew = !this.files.has(normalized);
    const now = new Date();

    this.files.set(normalized, {
      content: new Uint8Array(content), // Store a copy
      createdAt: isNew ? now : this.files.get(normalized)!.createdAt,
      modifiedAt: now,
    });

    this.emitWatchEvent(isNew ? 'create' : 'modify', normalized);
  }

  async writeTextFile(path: string, content: string): Promise<void> {
    await this.writeFile(path, stringToBytes(content));
  }

  async deleteFile(path: string): Promise<void> {
    const normalized = validatePath(path);

    if (this.directories.has(normalized)) {
      throw new IsDirectoryError(path);
    }

    if (!this.files.has(normalized)) {
      throw new FileNotFoundError(path);
    }

    this.files.delete(normalized);
    this.emitWatchEvent('delete', normalized);
  }

  async exists(path: string): Promise<boolean> {
    const normalized = validatePath(path);
    return this.files.has(normalized) || this.directories.has(normalized);
  }

  async stat(path: string): Promise<FileStat> {
    const normalized = validatePath(path);

    // Check if it's a directory
    if (this.directories.has(normalized)) {
      const now = new Date();
      return {
        isFile: false,
        isDirectory: true,
        size: 0,
        createdAt: now,
        modifiedAt: now,
      };
    }

    // Check if it's a file
    const entry = this.files.get(normalized);
    if (entry) {
      return {
        isFile: true,
        isDirectory: false,
        size: entry.content.length,
        createdAt: entry.createdAt,
        modifiedAt: entry.modifiedAt,
      };
    }

    throw new FileNotFoundError(path);
  }

  async listDir(path: string): Promise<DirEntry[]> {
    const normalized = path === '' || path === '.' ? '' : validatePath(path);

    // Check if path exists
    if (normalized !== '' && !this.directories.has(normalized)) {
      if (this.files.has(normalized)) {
        throw new NotADirectoryError(path);
      }
      throw new FileNotFoundError(path);
    }

    const prefix = normalized === '' ? '' : normalized + '/';
    const entries: Map<string, DirEntry> = new Map();

    // Find all files and directories directly under this path
    for (const filePath of this.files.keys()) {
      if (normalized === '' || filePath.startsWith(prefix)) {
        const relativePath = normalized === '' ? filePath : filePath.slice(prefix.length);
        const parts = relativePath.split('/');
        const name = parts[0];

        if (name && !entries.has(name)) {
          if (parts.length === 1) {
            // Direct file
            entries.set(name, {
              name,
              path: joinPath(normalized, name),
              isFile: true,
              isDirectory: false,
            });
          } else {
            // Directory containing files
            entries.set(name, {
              name,
              path: joinPath(normalized, name),
              isFile: false,
              isDirectory: true,
            });
          }
        }
      }
    }

    // Also check explicit directories
    for (const dirPath of this.directories) {
      if (normalized === '' || dirPath.startsWith(prefix)) {
        const relativePath = normalized === '' ? dirPath : dirPath.slice(prefix.length);
        const parts = relativePath.split('/');
        const name = parts[0];

        if (name && !entries.has(name) && name !== '.') {
          entries.set(name, {
            name,
            path: joinPath(normalized, name),
            isFile: false,
            isDirectory: true,
          });
        }
      }
    }

    return Array.from(entries.values())
      .filter((entry) => !matchesIgnorePattern(entry.name, this.ignorePatterns))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async mkdir(path: string, options?: MkdirOptions): Promise<void> {
    const normalized = validatePath(path);

    if (this.files.has(normalized)) {
      throw new FileExistsError(path);
    }

    if (this.directories.has(normalized)) {
      // Directory already exists, not an error
      return;
    }

    if (options?.recursive) {
      // Create all parent directories
      const parents = getParentDirs(normalized);
      for (const parent of parents) {
        if (this.files.has(parent)) {
          throw new NotADirectoryError(parent);
        }
        this.directories.add(parent);
      }
    } else {
      // Check that parent exists
      const parent = dirname(normalized);
      if (parent && parent !== '.' && !this.directories.has(parent)) {
        throw new FileNotFoundError(parent);
      }
    }

    this.directories.add(normalized);
    this.emitWatchEvent('create', normalized);
  }

  async rmdir(path: string, options?: RmdirOptions): Promise<void> {
    const normalized = validatePath(path);

    if (!this.directories.has(normalized)) {
      if (this.files.has(normalized)) {
        throw new NotADirectoryError(path);
      }
      throw new FileNotFoundError(path);
    }

    const prefix = normalized + '/';

    // Check if directory is empty
    const hasContents =
      Array.from(this.files.keys()).some((p) => p.startsWith(prefix)) ||
      Array.from(this.directories).some((d) => d.startsWith(prefix));

    if (hasContents && !options?.recursive) {
      throw new DirectoryNotEmptyError(path);
    }

    if (options?.recursive) {
      // Remove all files under this directory
      for (const filePath of Array.from(this.files.keys())) {
        if (filePath.startsWith(prefix)) {
          this.files.delete(filePath);
        }
      }

      // Remove all subdirectories
      for (const dirPath of Array.from(this.directories)) {
        if (dirPath.startsWith(prefix)) {
          this.directories.delete(dirPath);
        }
      }
    }

    this.directories.delete(normalized);
    this.emitWatchEvent('delete', normalized);
  }

  async copyFile(src: string, dest: string): Promise<void> {
    const content = await this.readFile(src);
    await this.writeFile(dest, content);
  }

  async moveFile(src: string, dest: string): Promise<void> {
    const content = await this.readFile(src);
    const srcNormalized = validatePath(src);
    const srcEntry = this.files.get(srcNormalized)!;

    await this.writeFile(dest, content);

    // Preserve creation time from source
    const destNormalized = validatePath(dest);
    const destEntry = this.files.get(destNormalized)!;
    destEntry.createdAt = srcEntry.createdAt;

    this.files.delete(srcNormalized);
    this.emitWatchEvent('delete', srcNormalized);
  }

  watch(path: string, callback: WatchCallback): Watcher {
    const normalized = path === '' || path === '.' ? '' : validatePath(path);

    const entry: WatcherEntry = {
      path: normalized,
      callback,
    };

    this.watchers.add(entry);

    return {
      close: () => {
        this.watchers.delete(entry);
      },
    };
  }

  // ============================================
  // VirtualFileSystem-specific methods
  // ============================================

  /**
   * Export the current file system state to a serializable object.
   * Binary content is converted to base64 strings.
   */
  export(): SerializedFileTree {
    const result: SerializedFileTree = {};

    for (const [path, entry] of this.files) {
      const parts = path.split('/');
      let current = result;

      for (let i = 0; i < parts.length - 1; i++) {
        const part = parts[i]!;
        if (!(part in current)) {
          current[part] = {};
        }
        current = current[part] as SerializedFileTree;
      }

      const fileName = parts[parts.length - 1]!;
      // Try to decode as UTF-8 text, fallback to base64
      try {
        const text = bytesToString(entry.content);
        // Check if it round-trips correctly (valid UTF-8)
        const roundTripped = stringToBytes(text);
        if (
          roundTripped.length === entry.content.length &&
          roundTripped.every((b, i) => b === entry.content[i])
        ) {
          current[fileName] = text;
        } else {
          current[fileName] = `base64:${bytesToBase64(entry.content)}`;
        }
      } catch {
        current[fileName] = `base64:${bytesToBase64(entry.content)}`;
      }
    }

    return result;
  }

  /**
   * Import a file system state from a serialized object.
   * Merges with existing content (use clear() first if you want to replace).
   */
  import(tree: SerializedFileTree): void {
    this.importSerializedTree('', tree);
  }

  private importSerializedTree(basePath: string, tree: SerializedFileTree): void {
    for (const [name, value] of Object.entries(tree)) {
      const path = basePath ? joinPath(basePath, name) : name;

      if (typeof value === 'string') {
        // Check if it's base64 encoded
        let content: Uint8Array;
        if (value.startsWith('base64:')) {
          content = base64ToBytes(value.slice(7));
        } else {
          content = stringToBytes(value);
        }

        this.files.set(path, {
          content,
          createdAt: new Date(),
          modifiedAt: new Date(),
        });

        // Ensure parent directories exist
        for (const dir of getParentDirs(path)) {
          this.directories.add(dir);
        }
      } else {
        // Directory
        this.directories.add(path);
        this.importSerializedTree(path, value);
      }
    }
  }

  /**
   * Clear all files and directories
   */
  clear(): void {
    this.files.clear();
    this.directories.clear();
    this.directories.add('.'); // Root always exists
  }

  /**
   * Get the number of files in the virtual file system
   */
  get fileCount(): number {
    return this.files.size;
  }

  /**
   * Get the number of directories in the virtual file system
   */
  get directoryCount(): number {
    return this.directories.size;
  }
}

