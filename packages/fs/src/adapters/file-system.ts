import * as fs from 'node:fs/promises';
import * as fsSync from 'node:fs';
import * as nodePath from 'node:path';
import type {
  IFileSystem,
  FileStat,
  DirEntry,
  MkdirOptions,
  RmdirOptions,
  WatchCallback,
  Watcher,
  WatchEventType,
  FileSystemOptions,
} from '../types';
import {
  FileNotFoundError,
  IsDirectoryError,
  NotADirectoryError,
  DirectoryNotEmptyError,
} from '../errors';
import {
  validatePath,
  joinPath,
  basename,
  stringToBytes,
  bytesToString,
  matchesIgnorePattern,
} from '../utils';

/**
 * File system adapter that wraps Node.js fs module.
 * All paths are relative to the basePath provided in the constructor.
 */
export class LocalFileSystem implements IFileSystem {
  private readonly basePath: string;
  private readonly ignorePatterns: string[];

  /**
   * Create a new LocalFileSystem
   * @param basePath - The root directory for all operations
   * @param options - Optional configuration options
   */
  constructor(basePath: string, options?: FileSystemOptions) {
    // Resolve to absolute path
    this.basePath = nodePath.resolve(basePath);
    this.ignorePatterns = options?.ignore ?? [];
  }

  /**
   * Convert a relative path to an absolute path within the base directory
   */
  private resolvePath(path: string): string {
    const validated = validatePath(path);
    return nodePath.join(this.basePath, validated);
  }

  /**
   * Convert an absolute path back to a relative path
   */
  private toRelativePath(absolutePath: string): string {
    return nodePath.relative(this.basePath, absolutePath).replace(/\\/g, '/');
  }

  async readFile(path: string): Promise<Uint8Array> {
    const absolutePath = this.resolvePath(path);
    try {
      const buffer = await fs.readFile(absolutePath);
      return new Uint8Array(buffer);
    } catch (error) {
      if (this.isNodeError(error) && error.code === 'ENOENT') {
        throw new FileNotFoundError(path);
      }
      if (this.isNodeError(error) && error.code === 'EISDIR') {
        throw new IsDirectoryError(path);
      }
      throw error;
    }
  }

  async readTextFile(path: string): Promise<string> {
    const bytes = await this.readFile(path);
    return bytesToString(bytes);
  }

  async writeFile(path: string, content: Uint8Array): Promise<void> {
    const absolutePath = this.resolvePath(path);
    // Ensure parent directory exists
    const dir = nodePath.dirname(absolutePath);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(absolutePath, content);
  }

  async writeTextFile(path: string, content: string): Promise<void> {
    await this.writeFile(path, stringToBytes(content));
  }

  async deleteFile(path: string): Promise<void> {
    const absolutePath = this.resolvePath(path);
    try {
      const stat = await fs.stat(absolutePath);
      if (stat.isDirectory()) {
        throw new IsDirectoryError(path);
      }
      await fs.unlink(absolutePath);
    } catch (error) {
      if (error instanceof IsDirectoryError) {
        throw error;
      }
      if (this.isNodeError(error) && error.code === 'ENOENT') {
        throw new FileNotFoundError(path);
      }
      throw error;
    }
  }

  async exists(path: string): Promise<boolean> {
    const absolutePath = this.resolvePath(path);
    try {
      await fs.access(absolutePath);
      return true;
    } catch {
      return false;
    }
  }

  async stat(path: string): Promise<FileStat> {
    const absolutePath = this.resolvePath(path);
    try {
      const stats = await fs.stat(absolutePath);
      return {
        isFile: stats.isFile(),
        isDirectory: stats.isDirectory(),
        size: stats.size,
        createdAt: stats.birthtime,
        modifiedAt: stats.mtime,
      };
    } catch (error) {
      if (this.isNodeError(error) && error.code === 'ENOENT') {
        throw new FileNotFoundError(path);
      }
      throw error;
    }
  }

  async listDir(path: string): Promise<DirEntry[]> {
    const absolutePath = this.resolvePath(path);
    try {
      const entries = await fs.readdir(absolutePath, { withFileTypes: true });
      return entries
        .filter((entry) => !matchesIgnorePattern(entry.name, this.ignorePatterns))
        .map((entry) => ({
          name: entry.name,
          path: joinPath(path, entry.name),
          isFile: entry.isFile(),
          isDirectory: entry.isDirectory(),
        }));
    } catch (error) {
      if (this.isNodeError(error) && error.code === 'ENOENT') {
        throw new FileNotFoundError(path);
      }
      if (this.isNodeError(error) && error.code === 'ENOTDIR') {
        throw new NotADirectoryError(path);
      }
      throw error;
    }
  }

  async mkdir(path: string, options?: MkdirOptions): Promise<void> {
    const absolutePath = this.resolvePath(path);
    await fs.mkdir(absolutePath, { recursive: options?.recursive ?? false });
  }

  async rmdir(path: string, options?: RmdirOptions): Promise<void> {
    const absolutePath = this.resolvePath(path);
    try {
      if (options?.recursive) {
        await fs.rm(absolutePath, { recursive: true, force: false });
      } else {
        await fs.rmdir(absolutePath);
      }
    } catch (error) {
      if (this.isNodeError(error) && error.code === 'ENOENT') {
        throw new FileNotFoundError(path);
      }
      if (this.isNodeError(error) && error.code === 'ENOTEMPTY') {
        throw new DirectoryNotEmptyError(path);
      }
      throw error;
    }
  }

  async copyFile(src: string, dest: string): Promise<void> {
    const absoluteSrc = this.resolvePath(src);
    const absoluteDest = this.resolvePath(dest);
    try {
      // Ensure destination directory exists
      const destDir = nodePath.dirname(absoluteDest);
      await fs.mkdir(destDir, { recursive: true });
      await fs.copyFile(absoluteSrc, absoluteDest);
    } catch (error) {
      if (this.isNodeError(error) && error.code === 'ENOENT') {
        throw new FileNotFoundError(src);
      }
      throw error;
    }
  }

  async moveFile(src: string, dest: string): Promise<void> {
    const absoluteSrc = this.resolvePath(src);
    const absoluteDest = this.resolvePath(dest);
    try {
      // Ensure destination directory exists
      const destDir = nodePath.dirname(absoluteDest);
      await fs.mkdir(destDir, { recursive: true });
      await fs.rename(absoluteSrc, absoluteDest);
    } catch (error) {
      if (this.isNodeError(error) && error.code === 'ENOENT') {
        throw new FileNotFoundError(src);
      }
      throw error;
    }
  }

  watch(path: string, callback: WatchCallback): Watcher {
    const absolutePath = this.resolvePath(path);

    const watcher = fsSync.watch(
      absolutePath,
      { recursive: true },
      (eventType, filename) => {
        if (!filename) return;

        const relativePath = joinPath(path, filename.toString().replace(/\\/g, '/'));

        // Map Node.js events to our event types
        let type: WatchEventType;
        if (eventType === 'rename') {
          // 'rename' can mean create or delete - we need to check if file exists
          const fullPath = nodePath.join(absolutePath, filename.toString());
          try {
            fsSync.accessSync(fullPath);
            type = 'create';
          } catch {
            type = 'delete';
          }
        } else {
          type = 'modify';
        }

        callback({ type, path: relativePath });
      }
    );

    return {
      close: () => watcher.close(),
    };
  }

  /**
   * Type guard for Node.js system errors
   */
  private isNodeError(error: unknown): error is NodeJS.ErrnoException {
    return error instanceof Error && 'code' in error;
  }
}

