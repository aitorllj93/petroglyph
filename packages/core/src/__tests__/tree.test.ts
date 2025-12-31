import { describe, it, expect, beforeEach } from 'bun:test';
import { VirtualFileSystem } from '@petroglyph/fs';
import { createCave } from '../cave';

describe('TreeNamespace', () => {
  let fs: VirtualFileSystem;

  beforeEach(() => {
    fs = new VirtualFileSystem({
      'Notes': {
        'my-note.md': '# My Note',
        'another-note.md': '# Another Note',
        'nested': {
          'deep-note.md': '# Deep Note',
          'even-deeper': {
            'deepest.md': '# Deepest Note',
          },
        },
      },
      'Assets': {
        'image.png': new Uint8Array([137, 80, 78, 71]), // PNG magic bytes
        'document.pdf': new Uint8Array([37, 80, 68, 70]), // PDF magic bytes
      },
      'root-note.md': '# Root Note',
    });
  });

  describe('nested()', () => {
    it('should return the complete tree structure', async () => {
      const cave = await createCave({ fileSystem: fs });
      const tree = await cave.tree.nested();

      expect(tree.type).toBe('directory');
      expect(tree.path).toBe('.');
      expect(tree.children).toBeDefined();
      expect(tree.children!.length).toBe(3); // Notes, Assets, root-note.md
    });

    it('should have directories before files, sorted alphabetically', async () => {
      const cave = await createCave({ fileSystem: fs });
      const tree = await cave.tree.nested();

      const names = tree.children!.map(c => c.name);
      // Directories first (Assets, Notes), then files (root-note.md)
      expect(names).toEqual(['Assets', 'Notes', 'root-note.md']);
    });

    it('should include nested children correctly', async () => {
      const cave = await createCave({ fileSystem: fs });
      const tree = await cave.tree.nested();

      const notesDir = tree.children!.find(c => c.name === 'Notes');
      expect(notesDir).toBeDefined();
      expect(notesDir!.type).toBe('directory');
      expect(notesDir!.children!.length).toBe(3); // nested, another-note.md, my-note.md

      const nestedDir = notesDir!.children!.find(c => c.name === 'nested');
      expect(nestedDir).toBeDefined();
      expect(nestedDir!.children!.length).toBe(2); // even-deeper, deep-note.md
    });

    it('should filter by extensions', async () => {
      const cave = await createCave({ fileSystem: fs });
      const tree = await cave.tree.nested({ extensions: ['md'] });

      // Should only include directories with .md files and .md files themselves
      const assetsDir = tree.children!.find(c => c.name === 'Assets');
      expect(assetsDir).toBeUndefined(); // Assets only has png and pdf

      const notesDir = tree.children!.find(c => c.name === 'Notes');
      expect(notesDir).toBeDefined();
    });

    it('should filter by multiple extensions', async () => {
      const cave = await createCave({ fileSystem: fs });
      const tree = await cave.tree.nested({ extensions: ['png', 'pdf'] });

      const assetsDir = tree.children!.find(c => c.name === 'Assets');
      expect(assetsDir).toBeDefined();
      expect(assetsDir!.children!.length).toBe(2);

      const notesDir = tree.children!.find(c => c.name === 'Notes');
      expect(notesDir).toBeUndefined(); // Notes only has .md files
    });

    it('should limit depth with maxDepth', async () => {
      const cave = await createCave({ fileSystem: fs });
      const tree = await cave.tree.nested({ maxDepth: 1 });

      const notesDir = tree.children!.find(c => c.name === 'Notes');
      expect(notesDir).toBeDefined();

      // nested directory should exist but with empty children (depth limit reached)
      const nestedDir = notesDir!.children!.find(c => c.name === 'nested');
      expect(nestedDir).toBeDefined();
      expect(nestedDir!.children).toEqual([]);
    });

    it('should start from a specific path', async () => {
      const cave = await createCave({ fileSystem: fs });
      const tree = await cave.tree.nested({ path: 'Notes' });

      expect(tree.name).toBe('Notes');
      expect(tree.path).toBe('Notes');
      expect(tree.children!.length).toBe(3);
    });

    it('should handle empty directories', async () => {
      const emptyFs = new VirtualFileSystem({
        'empty-folder': {},
        'file.md': '# Content',
      });
      const cave = await createCave({ fileSystem: emptyFs });
      const tree = await cave.tree.nested();

      const emptyDir = tree.children!.find(c => c.name === 'empty-folder');
      expect(emptyDir).toBeDefined();
      expect(emptyDir!.type).toBe('directory');
      expect(emptyDir!.children).toEqual([]);
    });

    it('should return empty tree for empty cave', async () => {
      const emptyFs = new VirtualFileSystem();
      const cave = await createCave({ fileSystem: emptyFs });
      const tree = await cave.tree.nested();

      expect(tree.type).toBe('directory');
      expect(tree.children).toEqual([]);
    });
  });

  describe('flat()', () => {
    it('should return all entries as a flat list', async () => {
      const cave = await createCave({ fileSystem: fs });
      const entries = await cave.tree.flat();

      // Count: Assets(1) + 2 files, Notes(1) + 2 files + nested(1) + 1 file + even-deeper(1) + 1 file, root-note.md(1)
      // = 3 + 5 + 1 = 9 entries minimum
      expect(entries.length).toBeGreaterThan(5);
    });

    it('should include correct depth information', async () => {
      const cave = await createCave({ fileSystem: fs });
      const entries = await cave.tree.flat();

      const rootNote = entries.find(e => e.name === 'root-note.md');
      expect(rootNote).toBeDefined();
      expect(rootNote!.depth).toBe(0);
      expect(rootNote!.parentPath).toBeNull();

      const deepNote = entries.find(e => e.name === 'deep-note.md');
      expect(deepNote).toBeDefined();
      expect(deepNote!.depth).toBe(2);
      expect(deepNote!.parentPath).toBe('Notes/nested');
    });

    it('should include correct parent paths', async () => {
      const cave = await createCave({ fileSystem: fs });
      const entries = await cave.tree.flat();

      const notesDir = entries.find(e => e.name === 'Notes');
      expect(notesDir).toBeDefined();
      expect(notesDir!.parentPath).toBeNull();

      const nestedDir = entries.find(e => e.name === 'nested');
      expect(nestedDir).toBeDefined();
      expect(nestedDir!.parentPath).toBe('Notes');
    });

    it('should filter by extensions', async () => {
      const cave = await createCave({ fileSystem: fs });
      const entries = await cave.tree.flat({ extensions: ['md'] });

      const pngFile = entries.find(e => e.name === 'image.png');
      expect(pngFile).toBeUndefined();

      const mdFiles = entries.filter(e => e.type === 'file');
      expect(mdFiles.every(f => f.name.endsWith('.md'))).toBe(true);
    });

    it('should limit depth with maxDepth', async () => {
      const cave = await createCave({ fileSystem: fs });
      const entries = await cave.tree.flat({ maxDepth: 0 });

      // Should only include root level entries
      expect(entries.every(e => e.depth === 0)).toBe(true);
      expect(entries.some(e => e.name === 'Notes')).toBe(true);
      expect(entries.some(e => e.name === 'root-note.md')).toBe(true);
    });

    it('should start from a specific path', async () => {
      const cave = await createCave({ fileSystem: fs });
      const entries = await cave.tree.flat({ path: 'Notes/nested' });

      expect(entries.length).toBeGreaterThan(0);
      expect(entries.some(e => e.name === 'deep-note.md')).toBe(true);
      expect(entries.some(e => e.name === 'even-deeper')).toBe(true);
    });

    it('should return empty list for empty cave', async () => {
      const emptyFs = new VirtualFileSystem();
      const cave = await createCave({ fileSystem: emptyFs });
      const entries = await cave.tree.flat();

      expect(entries).toEqual([]);
    });

    it('should have directories before files at each level', async () => {
      const cave = await createCave({ fileSystem: fs });
      const entries = await cave.tree.flat();

      // Check root level ordering
      const rootEntries = entries.filter(e => e.depth === 0);
      const rootDirs = rootEntries.filter(e => e.type === 'directory');
      const rootFiles = rootEntries.filter(e => e.type === 'file');

      // All directories should come before files
      if (rootDirs.length > 0 && rootFiles.length > 0) {
        const lastDirIndex = rootEntries.findIndex(e => e === rootDirs[rootDirs.length - 1]);
        const firstFileIndex = rootEntries.findIndex(e => e === rootFiles[0]);
        expect(lastDirIndex).toBeLessThan(firstFileIndex);
      }
    });
  });

  describe('combined options', () => {
    it('should apply both extensions and maxDepth filters', async () => {
      const cave = await createCave({ fileSystem: fs });
      const tree = await cave.tree.nested({ extensions: ['md'], maxDepth: 1 });

      // Should only have md files and directories containing them, limited to depth 1
      const notesDir = tree.children!.find(c => c.name === 'Notes');
      expect(notesDir).toBeDefined();

      const nestedDir = notesDir!.children!.find(c => c.name === 'nested');
      expect(nestedDir).toBeDefined();
      expect(nestedDir!.children).toEqual([]); // Depth limit reached
    });

    it('should apply path, extensions, and maxDepth together', async () => {
      const cave = await createCave({ fileSystem: fs });
      const entries = await cave.tree.flat({
        path: 'Notes',
        extensions: ['md'],
        maxDepth: 1,
      });

      // Should only include entries from Notes, only .md files, max depth 1 from Notes
      expect(entries.some(e => e.name === 'my-note.md')).toBe(true);
      expect(entries.some(e => e.name === 'nested')).toBe(true);

      // Depth 2 items from Notes (like deep-note.md) should still be included
      // since maxDepth is relative to the starting path
      const deepNote = entries.find(e => e.name === 'deep-note.md');
      expect(deepNote).toBeDefined();
    });
  });
});

