import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import type { IFileSystemAdapter } from '../types.js';
import { FileSystemAdapter } from '../adapters/file-system.js';
import { VirtualFileSystemAdapter } from '../adapters/virtual-file-system.js';
import {
  FileNotFoundError,
  IsDirectoryError,
  NotADirectoryError,
  DirectoryNotEmptyError,
} from '../errors.js';

/**
 * Contract tests that both FileSystemAdapter and VirtualFileSystemAdapter must pass.
 * This ensures consistent behavior across all adapter implementations.
 */
function createAdapterTestSuite(
  name: string,
  createAdapter: () => Promise<{ adapter: IFileSystemAdapter; cleanup: () => Promise<void> }>
) {
  describe(`${name} - Contract Tests`, () => {
    let adapter: IFileSystemAdapter;
    let cleanup: () => Promise<void>;

    beforeEach(async () => {
      const result = await createAdapter();
      adapter = result.adapter;
      cleanup = result.cleanup;
    });

    afterEach(async () => {
      await cleanup();
    });

    describe('File Operations', () => {
      it('should write and read a text file', async () => {
        await adapter.writeTextFile('test.txt', 'Hello, World!');
        const content = await adapter.readTextFile('test.txt');
        expect(content).toBe('Hello, World!');
      });

      it('should write and read a binary file', async () => {
        const data = new Uint8Array([0x00, 0x01, 0x02, 0xff, 0xfe]);
        await adapter.writeFile('test.bin', data);
        const content = await adapter.readFile('test.bin');
        expect(content).toEqual(data);
      });

      it('should overwrite existing file', async () => {
        await adapter.writeTextFile('test.txt', 'First');
        await adapter.writeTextFile('test.txt', 'Second');
        const content = await adapter.readTextFile('test.txt');
        expect(content).toBe('Second');
      });

      it('should create parent directories when writing', async () => {
        await adapter.writeTextFile('a/b/c/test.txt', 'Nested');
        const content = await adapter.readTextFile('a/b/c/test.txt');
        expect(content).toBe('Nested');
      });

      it('should delete a file', async () => {
        await adapter.writeTextFile('test.txt', 'Hello');
        await adapter.deleteFile('test.txt');
        const exists = await adapter.exists('test.txt');
        expect(exists).toBe(false);
      });

      it('should throw FileNotFoundError when reading non-existent file', async () => {
        await expect(adapter.readFile('nonexistent.txt')).rejects.toThrow(FileNotFoundError);
      });

      it('should throw FileNotFoundError when deleting non-existent file', async () => {
        await expect(adapter.deleteFile('nonexistent.txt')).rejects.toThrow(FileNotFoundError);
      });

      it('should throw IsDirectoryError when reading a directory', async () => {
        await adapter.mkdir('mydir');
        await expect(adapter.readFile('mydir')).rejects.toThrow(IsDirectoryError);
      });

      it('should throw IsDirectoryError when deleting a directory with deleteFile', async () => {
        await adapter.mkdir('mydir');
        await expect(adapter.deleteFile('mydir')).rejects.toThrow(IsDirectoryError);
      });
    });

    describe('exists()', () => {
      it('should return false for non-existent path', async () => {
        expect(await adapter.exists('nonexistent')).toBe(false);
      });

      it('should return true for existing file', async () => {
        await adapter.writeTextFile('test.txt', 'Hello');
        expect(await adapter.exists('test.txt')).toBe(true);
      });

      it('should return true for existing directory', async () => {
        await adapter.mkdir('mydir');
        expect(await adapter.exists('mydir')).toBe(true);
      });
    });

    describe('stat()', () => {
      it('should return file stats for a file', async () => {
        await adapter.writeTextFile('test.txt', 'Hello, World!');
        const stat = await adapter.stat('test.txt');

        expect(stat.isFile).toBe(true);
        expect(stat.isDirectory).toBe(false);
        expect(stat.size).toBe(13); // "Hello, World!" is 13 bytes
        expect(stat.createdAt).toBeInstanceOf(Date);
        expect(stat.modifiedAt).toBeInstanceOf(Date);
      });

      it('should return directory stats for a directory', async () => {
        await adapter.mkdir('mydir');
        const stat = await adapter.stat('mydir');

        expect(stat.isFile).toBe(false);
        expect(stat.isDirectory).toBe(true);
      });

      it('should throw FileNotFoundError for non-existent path', async () => {
        await expect(adapter.stat('nonexistent')).rejects.toThrow(FileNotFoundError);
      });

      it('should update modifiedAt when file is modified', async () => {
        await adapter.writeTextFile('test.txt', 'First');
        const stat1 = await adapter.stat('test.txt');

        // Small delay to ensure different timestamp
        await new Promise((r) => setTimeout(r, 10));

        await adapter.writeTextFile('test.txt', 'Second');
        const stat2 = await adapter.stat('test.txt');

        expect(stat2.modifiedAt.getTime()).toBeGreaterThanOrEqual(stat1.modifiedAt.getTime());
      });
    });

    describe('Directory Operations', () => {
      it('should create a directory', async () => {
        await adapter.mkdir('mydir');
        const stat = await adapter.stat('mydir');
        expect(stat.isDirectory).toBe(true);
      });

      it('should create nested directories with recursive option', async () => {
        await adapter.mkdir('a/b/c', { recursive: true });
        expect(await adapter.exists('a')).toBe(true);
        expect(await adapter.exists('a/b')).toBe(true);
        expect(await adapter.exists('a/b/c')).toBe(true);
      });

      it('should list directory contents', async () => {
        await adapter.writeTextFile('dir/file1.txt', 'One');
        await adapter.writeTextFile('dir/file2.txt', 'Two');
        await adapter.mkdir('dir/subdir');

        const entries = await adapter.listDir('dir');

        expect(entries).toHaveLength(3);

        const file1 = entries.find((e) => e.name === 'file1.txt');
        expect(file1).toBeDefined();
        expect(file1!.isFile).toBe(true);
        expect(file1!.path).toBe('dir/file1.txt');

        const subdir = entries.find((e) => e.name === 'subdir');
        expect(subdir).toBeDefined();
        expect(subdir!.isDirectory).toBe(true);
      });

      it('should remove an empty directory', async () => {
        await adapter.mkdir('mydir');
        await adapter.rmdir('mydir');
        expect(await adapter.exists('mydir')).toBe(false);
      });

      it('should remove a directory recursively', async () => {
        await adapter.writeTextFile('mydir/file.txt', 'Hello');
        await adapter.mkdir('mydir/subdir');
        await adapter.rmdir('mydir', { recursive: true });
        expect(await adapter.exists('mydir')).toBe(false);
      });

      it('should throw DirectoryNotEmptyError when removing non-empty dir without recursive', async () => {
        await adapter.writeTextFile('mydir/file.txt', 'Hello');
        await expect(adapter.rmdir('mydir')).rejects.toThrow(DirectoryNotEmptyError);
      });

      it('should throw FileNotFoundError when listing non-existent directory', async () => {
        await expect(adapter.listDir('nonexistent')).rejects.toThrow(FileNotFoundError);
      });

      it('should throw NotADirectoryError when listing a file', async () => {
        await adapter.writeTextFile('test.txt', 'Hello');
        await expect(adapter.listDir('test.txt')).rejects.toThrow(NotADirectoryError);
      });
    });

    describe('Copy and Move', () => {
      it('should copy a file', async () => {
        await adapter.writeTextFile('source.txt', 'Original');
        await adapter.copyFile('source.txt', 'dest.txt');

        expect(await adapter.readTextFile('source.txt')).toBe('Original');
        expect(await adapter.readTextFile('dest.txt')).toBe('Original');
      });

      it('should copy a file to a nested path', async () => {
        await adapter.writeTextFile('source.txt', 'Original');
        await adapter.copyFile('source.txt', 'a/b/dest.txt');

        expect(await adapter.readTextFile('a/b/dest.txt')).toBe('Original');
      });

      it('should move a file', async () => {
        await adapter.writeTextFile('source.txt', 'Original');
        await adapter.moveFile('source.txt', 'dest.txt');

        expect(await adapter.exists('source.txt')).toBe(false);
        expect(await adapter.readTextFile('dest.txt')).toBe('Original');
      });

      it('should move a file to a nested path', async () => {
        await adapter.writeTextFile('source.txt', 'Original');
        await adapter.moveFile('source.txt', 'a/b/dest.txt');

        expect(await adapter.exists('source.txt')).toBe(false);
        expect(await adapter.readTextFile('a/b/dest.txt')).toBe('Original');
      });

      it('should throw FileNotFoundError when copying non-existent file', async () => {
        await expect(adapter.copyFile('nonexistent.txt', 'dest.txt')).rejects.toThrow(
          FileNotFoundError
        );
      });

      it('should throw FileNotFoundError when moving non-existent file', async () => {
        await expect(adapter.moveFile('nonexistent.txt', 'dest.txt')).rejects.toThrow(
          FileNotFoundError
        );
      });
    });

    describe('Path Handling', () => {
      it('should handle paths with forward slashes', async () => {
        await adapter.writeTextFile('a/b/c.txt', 'Hello');
        expect(await adapter.readTextFile('a/b/c.txt')).toBe('Hello');
      });

      it('should normalize paths with double slashes', async () => {
        await adapter.writeTextFile('a//b/c.txt', 'Hello');
        expect(await adapter.exists('a/b/c.txt')).toBe(true);
      });

      it('should handle paths with dots', async () => {
        await adapter.writeTextFile('a/./b/../b/c.txt', 'Hello');
        expect(await adapter.exists('a/b/c.txt')).toBe(true);
      });
    });

    describe('UTF-8 Content', () => {
      it('should handle UTF-8 text content', async () => {
        const content = '你好世界! مرحبا! שלום! 🎉';
        await adapter.writeTextFile('utf8.txt', content);
        expect(await adapter.readTextFile('utf8.txt')).toBe(content);
      });

      it('should handle empty files', async () => {
        await adapter.writeTextFile('empty.txt', '');
        expect(await adapter.readTextFile('empty.txt')).toBe('');
      });

      it('should handle large files', async () => {
        const content = 'x'.repeat(100000);
        await adapter.writeTextFile('large.txt', content);
        expect(await adapter.readTextFile('large.txt')).toBe(content);
      });
    });
  });
}

// ============================================
// Test Suite for FileSystemAdapter
// ============================================

createAdapterTestSuite('FileSystemAdapter', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'petroglyph-test-'));
  const adapter = new FileSystemAdapter(tempDir);

  return {
    adapter,
    cleanup: async () => {
      await fs.rm(tempDir, { recursive: true, force: true });
    },
  };
});

// ============================================
// Test Suite for VirtualFileSystemAdapter
// ============================================

createAdapterTestSuite('VirtualFileSystemAdapter', async () => {
  const adapter = new VirtualFileSystemAdapter();

  return {
    adapter,
    cleanup: async () => {
      // No cleanup needed for virtual file system
    },
  };
});

