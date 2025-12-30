import { describe, it, expect, beforeEach, mock } from 'bun:test';
import { VirtualFileSystem } from '../adapters/virtual-file-system';

describe('VirtualFileSystem - Specific Tests', () => {
  let adapter: VirtualFileSystem;

  beforeEach(() => {
    adapter = new VirtualFileSystem();
  });

  describe('Constructor with Initial Files', () => {
    it('should initialize with a simple file tree', () => {
      const vfs = new VirtualFileSystem({
        'file1.txt': 'Content 1',
        'file2.txt': 'Content 2',
      });

      expect(vfs.fileCount).toBe(2);
    });

    it('should initialize with nested directories', () => {
      const vfs = new VirtualFileSystem({
        docs: {
          'readme.md': '# README',
          guides: {
            'getting-started.md': '# Getting Started',
          },
        },
        'root.txt': 'Root file',
      });

      expect(vfs.fileCount).toBe(3);
    });

    it('should initialize with binary content', async () => {
      const binary = new Uint8Array([0x00, 0x01, 0x02, 0xff]);
      const vfs = new VirtualFileSystem({
        'data.bin': binary,
      });

      const content = await vfs.readFile('data.bin');
      expect(content).toEqual(binary);
    });

    it('should create parent directories automatically', async () => {
      const vfs = new VirtualFileSystem({
        'a/b/c/deep.txt': 'Deep file',
      });

      expect(await vfs.exists('a')).toBe(true);
      expect(await vfs.exists('a/b')).toBe(true);
      expect(await vfs.exists('a/b/c')).toBe(true);
    });
  });

  describe('Export/Import', () => {
    it('should export text files correctly', async () => {
      await adapter.writeTextFile('hello.txt', 'Hello, World!');
      await adapter.writeTextFile('dir/nested.txt', 'Nested content');

      const exported = adapter.export();

      expect(exported['hello.txt']).toBe('Hello, World!');
      expect((exported['dir'] as Record<string, string>)['nested.txt']).toBe('Nested content');
    });

    it('should export binary files as base64', async () => {
      const binary = new Uint8Array([0x00, 0xff, 0x80]);
      await adapter.writeFile('data.bin', binary);

      const exported = adapter.export();

      expect(exported['data.bin']).toBe('base64:AP+A');
    });

    it('should import text files correctly', async () => {
      adapter.import({
        'imported.txt': 'Imported content',
        'dir': {
          'nested.txt': 'Nested',
        },
      });

      expect(await adapter.readTextFile('imported.txt')).toBe('Imported content');
      expect(await adapter.readTextFile('dir/nested.txt')).toBe('Nested');
    });

    it('should import base64 encoded binary files', async () => {
      adapter.import({
        'data.bin': 'base64:AP+A',
      });

      const content = await adapter.readFile('data.bin');
      expect(content).toEqual(new Uint8Array([0x00, 0xff, 0x80]));
    });

    it('should merge imported files with existing ones', async () => {
      await adapter.writeTextFile('existing.txt', 'Existing');

      adapter.import({
        'new.txt': 'New file',
      });

      expect(await adapter.readTextFile('existing.txt')).toBe('Existing');
      expect(await adapter.readTextFile('new.txt')).toBe('New file');
    });

    it('should round-trip export/import correctly', async () => {
      await adapter.writeTextFile('text.txt', 'Hello');
      await adapter.writeFile('binary.bin', new Uint8Array([1, 2, 3]));
      await adapter.writeTextFile('dir/nested.txt', 'Nested');

      const exported = adapter.export();

      const newAdapter = new VirtualFileSystem();
      newAdapter.import(exported);

      expect(await newAdapter.readTextFile('text.txt')).toBe('Hello');
      expect(await newAdapter.readFile('binary.bin')).toEqual(new Uint8Array([1, 2, 3]));
      expect(await newAdapter.readTextFile('dir/nested.txt')).toBe('Nested');
    });
  });

  describe('clear()', () => {
    it('should remove all files', async () => {
      await adapter.writeTextFile('file1.txt', 'One');
      await adapter.writeTextFile('file2.txt', 'Two');
      await adapter.mkdir('dir');

      adapter.clear();

      expect(adapter.fileCount).toBe(0);
      expect(await adapter.exists('file1.txt')).toBe(false);
      expect(await adapter.exists('file2.txt')).toBe(false);
    });

    it('should preserve root directory after clear', async () => {
      await adapter.writeTextFile('test.txt', 'Hello');
      adapter.clear();

      // Should be able to list root directory
      const entries = await adapter.listDir('');
      expect(entries).toEqual([]);
    });
  });

  describe('File Watching', () => {
    it('should emit create event when file is created', async () => {
      const events: Array<{ type: string; path: string }> = [];
      const watcher = adapter.watch('', (event) => {
        events.push(event);
      });

      await adapter.writeTextFile('new.txt', 'Hello');

      expect(events).toContainEqual({ type: 'create', path: 'new.txt' });
      watcher.close();
    });

    it('should emit modify event when file is updated', async () => {
      await adapter.writeTextFile('existing.txt', 'Initial');

      const events: Array<{ type: string; path: string }> = [];
      const watcher = adapter.watch('', (event) => {
        events.push(event);
      });

      await adapter.writeTextFile('existing.txt', 'Updated');

      expect(events).toContainEqual({ type: 'modify', path: 'existing.txt' });
      watcher.close();
    });

    it('should emit delete event when file is deleted', async () => {
      await adapter.writeTextFile('to-delete.txt', 'Goodbye');

      const events: Array<{ type: string; path: string }> = [];
      const watcher = adapter.watch('', (event) => {
        events.push(event);
      });

      await adapter.deleteFile('to-delete.txt');

      expect(events).toContainEqual({ type: 'delete', path: 'to-delete.txt' });
      watcher.close();
    });

    it('should only emit events for watched path', async () => {
      const events: Array<{ type: string; path: string }> = [];
      const watcher = adapter.watch('watched', (event) => {
        events.push(event);
      });

      await adapter.writeTextFile('unwatched/file.txt', 'Not watched');
      await adapter.writeTextFile('watched/file.txt', 'Watched');

      expect(events).toHaveLength(1);
      expect(events[0]!.path).toBe('watched/file.txt');
      watcher.close();
    });

    it('should support multiple watchers', async () => {
      const events1: Array<{ type: string; path: string }> = [];
      const events2: Array<{ type: string; path: string }> = [];

      const watcher1 = adapter.watch('', (event) => events1.push(event));
      const watcher2 = adapter.watch('', (event) => events2.push(event));

      await adapter.writeTextFile('test.txt', 'Hello');

      expect(events1).toHaveLength(1);
      expect(events2).toHaveLength(1);

      watcher1.close();
      watcher2.close();
    });

    it('should stop emitting events after close', async () => {
      const events: Array<{ type: string; path: string }> = [];
      const watcher = adapter.watch('', (event) => events.push(event));

      await adapter.writeTextFile('before.txt', 'Before');
      watcher.close();
      await adapter.writeTextFile('after.txt', 'After');

      expect(events).toHaveLength(1);
      expect(events[0]!.path).toBe('before.txt');
    });

    it('should emit events for directory operations', async () => {
      const events: Array<{ type: string; path: string }> = [];
      const watcher = adapter.watch('', (event) => events.push(event));

      await adapter.mkdir('newdir');

      expect(events).toContainEqual({ type: 'create', path: 'newdir' });
      watcher.close();
    });

    it('should emit delete event when moving file (source)', async () => {
      await adapter.writeTextFile('source.txt', 'Content');

      const events: Array<{ type: string; path: string }> = [];
      const watcher = adapter.watch('', (event) => events.push(event));

      await adapter.moveFile('source.txt', 'dest.txt');

      expect(events).toContainEqual({ type: 'delete', path: 'source.txt' });
      expect(events).toContainEqual({ type: 'create', path: 'dest.txt' });
      watcher.close();
    });
  });

  describe('fileCount and directoryCount', () => {
    it('should track file count correctly', async () => {
      expect(adapter.fileCount).toBe(0);

      await adapter.writeTextFile('file1.txt', 'One');
      expect(adapter.fileCount).toBe(1);

      await adapter.writeTextFile('file2.txt', 'Two');
      expect(adapter.fileCount).toBe(2);

      await adapter.deleteFile('file1.txt');
      expect(adapter.fileCount).toBe(1);
    });

    it('should track directory count correctly', async () => {
      // Root directory exists by default
      expect(adapter.directoryCount).toBe(1);

      await adapter.mkdir('dir1');
      expect(adapter.directoryCount).toBe(2);

      await adapter.mkdir('dir2');
      expect(adapter.directoryCount).toBe(3);
    });
  });

  describe('Memory Isolation', () => {
    it('should not mutate stored content when input is modified', async () => {
      const original = new Uint8Array([1, 2, 3]);
      await adapter.writeFile('data.bin', original);

      // Modify the original array
      original[0] = 99;

      // Stored content should be unchanged
      const stored = await adapter.readFile('data.bin');
      expect(stored[0]).toBe(1);
    });

    it('should not allow mutation of returned content', async () => {
      await adapter.writeFile('data.bin', new Uint8Array([1, 2, 3]));

      const content = await adapter.readFile('data.bin');
      content[0] = 99;

      // Reading again should return original content
      const content2 = await adapter.readFile('data.bin');
      expect(content2[0]).toBe(1);
    });
  });

  describe('Edge Cases', () => {
    it('should handle root directory listing', async () => {
      await adapter.writeTextFile('root.txt', 'Root');
      await adapter.mkdir('subdir');

      const entries = await adapter.listDir('');
      expect(entries).toHaveLength(2);
    });

    it('should handle listing with dot path', async () => {
      await adapter.writeTextFile('test.txt', 'Hello');

      const entries = await adapter.listDir('.');
      expect(entries.some((e) => e.name === 'test.txt')).toBe(true);
    });

    it('should reject paths with leading slashes for security', async () => {
      const { PathSecurityError } = await import('../errors');
      await expect(adapter.writeTextFile('/test.txt', 'Hello')).rejects.toThrow(
        PathSecurityError
      );
    });

    it('should sort directory entries by name', async () => {
      await adapter.writeTextFile('c.txt', 'C');
      await adapter.writeTextFile('a.txt', 'A');
      await adapter.writeTextFile('b.txt', 'B');

      const entries = await adapter.listDir('');
      expect(entries.map((e) => e.name)).toEqual(['a.txt', 'b.txt', 'c.txt']);
    });
  });

  describe('Ignore Patterns', () => {
    it('should filter files matching ignore patterns in listDir', async () => {
      const vfs = new VirtualFileSystem(
        {
          'file.txt': 'Hello',
          'debug.log': 'Log content',
          node_modules: {
            'package.json': '{}',
          },
        },
        { ignore: ['*.log', 'node_modules'] }
      );

      const entries = await vfs.listDir('');

      expect(entries.map((e) => e.name)).toEqual(['file.txt']);
    });

    it('should support glob patterns with wildcards', async () => {
      const vfs = new VirtualFileSystem(
        {
          'readme.md': '# Readme',
          'notes.md': '# Notes',
          'test-file.txt': 'Test',
          'file.txt': 'Hello',
        },
        { ignore: ['*.md', 'test-*'] }
      );

      const entries = await vfs.listDir('');

      expect(entries.map((e) => e.name)).toEqual(['file.txt']);
    });

    it('should ignore dot files when pattern matches', async () => {
      const vfs = new VirtualFileSystem(undefined, {
        ignore: ['.git', '.DS_Store'],
      });

      await vfs.mkdir('.git');
      await vfs.writeTextFile('.DS_Store', '');
      await vfs.writeTextFile('file.txt', 'Hello');

      const entries = await vfs.listDir('');

      expect(entries.map((e) => e.name)).toEqual(['file.txt']);
    });

    it('should work with empty ignore array', async () => {
      const vfs = new VirtualFileSystem(
        {
          'file.txt': 'Hello',
        },
        { ignore: [] }
      );

      const entries = await vfs.listDir('');

      expect(entries.map((e) => e.name)).toContain('file.txt');
    });

    it('should work with initial files and options', async () => {
      const vfs = new VirtualFileSystem(
        {
          'keep.txt': 'Keep',
          'ignore.log': 'Ignore',
          data: {
            'file.json': '{}',
          },
        },
        { ignore: ['*.log'] }
      );

      const entries = await vfs.listDir('');

      expect(entries.map((e) => e.name).sort()).toEqual(['data', 'keep.txt']);
    });

    it('should filter in nested directories too', async () => {
      const vfs = new VirtualFileSystem(
        {
          docs: {
            'readme.md': '# Readme',
            'notes.txt': 'Notes',
            'temp.log': 'Log',
          },
        },
        { ignore: ['*.log'] }
      );

      const entries = await vfs.listDir('docs');

      expect(entries.map((e) => e.name).sort()).toEqual(['notes.txt', 'readme.md']);
    });
  });
});

