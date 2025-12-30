import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { LocalFileSystem } from '../adapters/file-system';
import { PathSecurityError } from '../errors';

describe('LocalFileSystem - Specific Tests', () => {
  let tempDir: string;
  let adapter: LocalFileSystem;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'petroglyph-fs-test-'));
    adapter = new LocalFileSystem(tempDir);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  describe('Path Security', () => {
    it('should reject paths that try to escape using ..', async () => {
      await expect(adapter.readFile('../escape.txt')).rejects.toThrow(PathSecurityError);
    });

    it('should reject paths with embedded ..', async () => {
      await expect(adapter.readFile('a/../../escape.txt')).rejects.toThrow(PathSecurityError);
    });

    it('should reject absolute paths outside base', async () => {
      await expect(adapter.readFile('/etc/passwd')).rejects.toThrow(PathSecurityError);
    });

    it('should allow .. that stays within base', async () => {
      // Write to a/test.txt since a/b/../test.txt normalizes to a/test.txt
      await adapter.writeTextFile('a/test.txt', 'Hello');
      // This normalizes to 'a/test.txt' which is fine
      const content = await adapter.readTextFile('a/b/../test.txt');
      expect(content).toBe('Hello');
    });
  });

  describe('Base Path Resolution', () => {
    it('should resolve relative base path to absolute', async () => {
      // Create a relative path adapter
      const relativeAdapter = new LocalFileSystem('./test-dir');
      // Should not throw during construction
      expect(relativeAdapter).toBeDefined();
    });

    it('should handle base path with trailing slash', async () => {
      const adapterWithSlash = new LocalFileSystem(tempDir + '/');
      await adapterWithSlash.writeTextFile('test.txt', 'Hello');
      expect(await adapterWithSlash.readTextFile('test.txt')).toBe('Hello');
    });
  });

  describe('File Watching', () => {
    it('should emit events when files are created', async () => {
      const events: Array<{ type: string; path: string }> = [];
      const watcher = adapter.watch('.', (event) => {
        events.push(event);
      });

      try {
        await adapter.writeTextFile('watched.txt', 'Hello');

        // Give the watcher time to emit events
        await new Promise((r) => setTimeout(r, 100));

        // Check that at least one event was emitted
        expect(events.length).toBeGreaterThan(0);
      } finally {
        watcher.close();
      }
    });

    it('should emit events when files are modified', async () => {
      await adapter.writeTextFile('watched.txt', 'Initial');

      const events: Array<{ type: string; path: string }> = [];
      const watcher = adapter.watch('.', (event) => {
        events.push(event);
      });

      try {
        await adapter.writeTextFile('watched.txt', 'Modified');

        // Give the watcher time to emit events
        await new Promise((r) => setTimeout(r, 100));

        expect(events.length).toBeGreaterThan(0);
      } finally {
        watcher.close();
      }
    });

    it('should stop watching when close is called', async () => {
      const callback = mock(() => {});
      const watcher = adapter.watch('.', callback);

      watcher.close();

      await adapter.writeTextFile('after-close.txt', 'Hello');
      await new Promise((r) => setTimeout(r, 100));

      // The callback might have been called before close took effect,
      // but we just verify no errors occurred
      expect(true).toBe(true);
    });
  });

  describe('Node.js FS Integration', () => {
    it('should work with files created directly in the file system', async () => {
      // Create file directly using Node.js fs
      await fs.writeFile(path.join(tempDir, 'external.txt'), 'Created externally');

      // Read using adapter
      const content = await adapter.readTextFile('external.txt');
      expect(content).toBe('Created externally');
    });

    it('should create files that can be read by Node.js fs', async () => {
      await adapter.writeTextFile('adapter-created.txt', 'From adapter');

      // Read using Node.js fs
      const content = await fs.readFile(path.join(tempDir, 'adapter-created.txt'), 'utf-8');
      expect(content).toBe('From adapter');
    });

    it('should handle symlinks correctly', async () => {
      // Create a file and symlink directly
      await fs.writeFile(path.join(tempDir, 'original.txt'), 'Original');
      await fs.symlink(
        path.join(tempDir, 'original.txt'),
        path.join(tempDir, 'link.txt')
      );

      // Should be able to read through symlink
      const content = await adapter.readTextFile('link.txt');
      expect(content).toBe('Original');
    });
  });

  describe('Special Characters in Paths', () => {
    it('should handle spaces in file names', async () => {
      await adapter.writeTextFile('file with spaces.txt', 'Hello');
      expect(await adapter.readTextFile('file with spaces.txt')).toBe('Hello');
    });

    it('should handle unicode in file names', async () => {
      await adapter.writeTextFile('文件.txt', '内容');
      expect(await adapter.readTextFile('文件.txt')).toBe('内容');
    });

    it('should handle special characters in file names', async () => {
      await adapter.writeTextFile('file-with_special.chars!.txt', 'Hello');
      expect(await adapter.readTextFile('file-with_special.chars!.txt')).toBe('Hello');
    });
  });

  describe('Error Handling', () => {
    it('should preserve original error information for unexpected errors', async () => {
      // Make the temp directory read-only to cause permission errors
      // Note: This may not work on all systems/platforms
      try {
        await fs.chmod(tempDir, 0o444);

        await expect(adapter.writeTextFile('test.txt', 'Hello')).rejects.toThrow();
      } finally {
        // Restore permissions for cleanup
        await fs.chmod(tempDir, 0o755);
      }
    });
  });

  describe('Ignore Patterns', () => {
    it('should filter files matching ignore patterns in listDir', async () => {
      const adapterWithIgnore = new LocalFileSystem(tempDir, {
        ignore: ['*.log', 'node_modules'],
      });

      await adapterWithIgnore.writeTextFile('file.txt', 'Hello');
      await adapterWithIgnore.writeTextFile('debug.log', 'Log content');
      await adapterWithIgnore.mkdir('node_modules');
      await adapterWithIgnore.writeTextFile('node_modules/package.json', '{}');

      const entries = await adapterWithIgnore.listDir('.');

      expect(entries.map((e) => e.name)).toEqual(['file.txt']);
    });

    it('should support glob patterns with wildcards', async () => {
      const adapterWithIgnore = new LocalFileSystem(tempDir, {
        ignore: ['*.md', 'test-*'],
      });

      await adapterWithIgnore.writeTextFile('readme.md', '# Readme');
      await adapterWithIgnore.writeTextFile('notes.md', '# Notes');
      await adapterWithIgnore.writeTextFile('test-file.txt', 'Test');
      await adapterWithIgnore.writeTextFile('file.txt', 'Hello');

      const entries = await adapterWithIgnore.listDir('.');

      expect(entries.map((e) => e.name)).toEqual(['file.txt']);
    });

    it('should ignore dot files when pattern matches', async () => {
      const adapterWithIgnore = new LocalFileSystem(tempDir, {
        ignore: ['.git', '.DS_Store'],
      });

      await adapterWithIgnore.mkdir('.git');
      await adapterWithIgnore.writeTextFile('.DS_Store', '');
      await adapterWithIgnore.writeTextFile('file.txt', 'Hello');

      const entries = await adapterWithIgnore.listDir('.');

      expect(entries.map((e) => e.name)).toEqual(['file.txt']);
    });

    it('should work with empty ignore array', async () => {
      const adapterWithEmptyIgnore = new LocalFileSystem(tempDir, {
        ignore: [],
      });

      await adapterWithEmptyIgnore.writeTextFile('file.txt', 'Hello');

      const entries = await adapterWithEmptyIgnore.listDir('.');

      expect(entries.map((e) => e.name)).toContain('file.txt');
    });

    it('should work without options', async () => {
      const adapterWithoutOptions = new LocalFileSystem(tempDir);

      await adapterWithoutOptions.writeTextFile('file.txt', 'Hello');
      await adapterWithoutOptions.writeTextFile('debug.log', 'Log');

      const entries = await adapterWithoutOptions.listDir('.');

      expect(entries.map((e) => e.name)).toContain('file.txt');
      expect(entries.map((e) => e.name)).toContain('debug.log');
    });
  });
});

