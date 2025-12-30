import { describe, it, expect, beforeEach } from 'vitest';
import { VirtualFileSystemAdapter } from '@petroglyph/fs';
import { NoteIndex } from '../utils/note-index';

describe('NoteIndex', () => {
  let fs: VirtualFileSystemAdapter;

  beforeEach(() => {
    fs = new VirtualFileSystemAdapter({
      'Notes': {
        'my-note.md': '# My Note\n\nContent here.',
        'another-note.md': '# Another Note',
        'nested': {
          'deep-note.md': '# Deep Note',
          'my-note.md': '# Nested My Note', // Same name as Notes/my-note.md
        },
      },
      'Journal': {
        '2024': {
          '01-january.md': '# January 2024',
          'my-note.md': '# Journal My Note', // Another duplicate
        },
        'daily.md': '# Daily Journal',
      },
      'Projects': {
        'ProjectA': {
          'readme.md': '# Project A',
          'notes.md': '# Project A Notes',
        },
        'ProjectB': {
          'readme.md': '# Project B',
        },
      },
    });
  });

  describe('build()', () => {
    it('should build an index from the file system', async () => {
      const index = await NoteIndex.build(fs);

      expect(index.size).toBe(10);
    });

    it('should work with empty file system', async () => {
      const emptyFs = new VirtualFileSystemAdapter();
      const index = await NoteIndex.build(emptyFs);

      expect(index.size).toBe(0);
    });

    it('should only index markdown files', async () => {
      const fsWithMixed = new VirtualFileSystemAdapter({
        'note.md': '# Note',
        'image.png': 'binary data',
        'style.css': '.class {}',
        'data.json': '{}',
        'another.md': '# Another',
      });

      const index = await NoteIndex.build(fsWithMixed);
      expect(index.size).toBe(2);
    });
  });

  describe('resolve()', () => {
    it('should resolve by full path', async () => {
      const index = await NoteIndex.build(fs);

      const path = index.resolve('Notes/my-note.md');
      expect(path).toBe('Notes/my-note.md');
    });

    it('should resolve by path without extension', async () => {
      const index = await NoteIndex.build(fs);

      const path = index.resolve('Notes/my-note');
      expect(path).toBe('Notes/my-note.md');
    });

    it('should resolve unique names without path', async () => {
      const index = await NoteIndex.build(fs);

      // 'another-note' only exists once
      const path = index.resolve('another-note');
      expect(path).toBe('Notes/another-note.md');
    });

    it('should be case-insensitive', async () => {
      const index = await NoteIndex.build(fs);

      expect(index.resolve('Another-Note')).toBe('Notes/another-note.md');
      expect(index.resolve('DAILY')).toBe('Journal/daily.md');
    });

    it('should return null for non-existent notes', async () => {
      const index = await NoteIndex.build(fs);

      expect(index.resolve('nonexistent')).toBeNull();
      expect(index.resolve('foo/bar/baz')).toBeNull();
    });

    describe('nearest neighbor resolution', () => {
      it('should resolve to the nearest note when multiple exist', async () => {
        const index = await NoteIndex.build(fs);

        // 'my-note' exists in Notes/, Notes/nested/, and Journal/2024/
        // When called from Notes/another-note.md, should resolve to Notes/my-note.md
        const path = index.resolve('my-note', 'Notes/another-note.md');
        expect(path).toBe('Notes/my-note.md');
      });

      it('should resolve to nested note when source is in same folder', async () => {
        const index = await NoteIndex.build(fs);

        // When called from Notes/nested/deep-note.md, should resolve to Notes/nested/my-note.md
        const path = index.resolve('my-note', 'Notes/nested/deep-note.md');
        expect(path).toBe('Notes/nested/my-note.md');
      });

      it('should resolve to journal note when source is in journal', async () => {
        const index = await NoteIndex.build(fs);

        // When called from Journal/2024/01-january.md, should resolve to Journal/2024/my-note.md
        const path = index.resolve('my-note', 'Journal/2024/01-january.md');
        expect(path).toBe('Journal/2024/my-note.md');
      });

      it('should resolve readme from ProjectA to ProjectA', async () => {
        const index = await NoteIndex.build(fs);

        // 'readme' exists in both ProjectA and ProjectB
        const pathA = index.resolve('readme', 'Projects/ProjectA/notes.md');
        expect(pathA).toBe('Projects/ProjectA/readme.md');

        const pathB = index.resolve('readme', 'Projects/ProjectB/other.md');
        expect(pathB).toBe('Projects/ProjectB/readme.md');
      });

      it('should still work without sourcePath (returns first match)', async () => {
        const index = await NoteIndex.build(fs);

        // Without sourcePath, returns one of the matches (deterministic)
        const path = index.resolve('my-note');
        expect(path).not.toBeNull();
        expect(path).toMatch(/my-note\.md$/);
      });
    });
  });

  describe('exists()', () => {
    it('should return true for existing notes', async () => {
      const index = await NoteIndex.build(fs);

      expect(index.exists('another-note')).toBe(true);
      expect(index.exists('Notes/my-note')).toBe(true);
      expect(index.exists('deep-note')).toBe(true);
    });

    it('should return false for non-existent notes', async () => {
      const index = await NoteIndex.build(fs);

      expect(index.exists('nonexistent')).toBe(false);
      expect(index.exists('fake/path')).toBe(false);
    });
  });

  describe('getPathsByName()', () => {
    it('should return all paths for a note name', async () => {
      const index = await NoteIndex.build(fs);

      const paths = index.getPathsByName('my-note');
      expect(paths).toHaveLength(3);
      expect(paths).toContain('Notes/my-note.md');
      expect(paths).toContain('Notes/nested/my-note.md');
      expect(paths).toContain('Journal/2024/my-note.md');
    });

    it('should return single path for unique names', async () => {
      const index = await NoteIndex.build(fs);

      const paths = index.getPathsByName('another-note');
      expect(paths).toHaveLength(1);
      expect(paths[0]).toBe('Notes/another-note.md');
    });

    it('should return empty array for non-existent names', async () => {
      const index = await NoteIndex.build(fs);

      expect(index.getPathsByName('nonexistent')).toEqual([]);
    });

    it('should be case-insensitive', async () => {
      const index = await NoteIndex.build(fs);

      expect(index.getPathsByName('MY-NOTE')).toHaveLength(3);
      expect(index.getPathsByName('DAILY')).toHaveLength(1);
    });
  });

  describe('getAllPaths()', () => {
    it('should return all indexed paths', async () => {
      const index = await NoteIndex.build(fs);

      const paths = index.getAllPaths();
      expect(paths).toHaveLength(10);
      expect(paths).toContain('Notes/my-note.md');
      expect(paths).toContain('Journal/daily.md');
    });
  });

  describe('hasPath()', () => {
    it('should check for exact path existence', async () => {
      const index = await NoteIndex.build(fs);

      expect(index.hasPath('Notes/my-note.md')).toBe(true);
      expect(index.hasPath('Notes/my-note')).toBe(false); // No .md = not found
      expect(index.hasPath('nonexistent.md')).toBe(false);
    });
  });
});

describe('NoteIndex with Cave integration', () => {
  it('should use nearest resolution when rendering WikiLinks', async () => {
    const fs = new VirtualFileSystemAdapter({
      'folder-a': {
        'source.md': '# Source\n\nLink to [[target]]',
        'target.md': '# Target A',
      },
      'folder-b': {
        'target.md': '# Target B',
      },
    });

    const index = await NoteIndex.build(fs);

    // When resolving 'target' from 'folder-a/source.md', should get 'folder-a/target.md'
    const path = index.resolve('target', 'folder-a/source.md');
    expect(path).toBe('folder-a/target.md');
  });
});

describe('NoteIndex incremental updates', () => {
  it('should add a path to the index', async () => {
    const fs = new VirtualFileSystemAdapter({
      'note-a.md': '# Note A',
    });

    const index = await NoteIndex.build(fs);
    expect(index.size).toBe(1);

    index.addPath('note-b.md');
    expect(index.size).toBe(2);
    expect(index.resolve('note-b')).toBe('note-b.md');
  });

  it('should not add duplicate paths', async () => {
    const fs = new VirtualFileSystemAdapter({
      'note-a.md': '# Note A',
    });

    const index = await NoteIndex.build(fs);
    index.addPath('note-a.md');
    expect(index.size).toBe(1);
  });

  it('should not add non-markdown files', async () => {
    const fs = new VirtualFileSystemAdapter({});
    const index = await NoteIndex.build(fs);

    index.addPath('image.png');
    index.addPath('data.json');
    expect(index.size).toBe(0);
  });

  it('should remove a path from the index', async () => {
    const fs = new VirtualFileSystemAdapter({
      'note-a.md': '# Note A',
      'note-b.md': '# Note B',
    });

    const index = await NoteIndex.build(fs);
    expect(index.size).toBe(2);

    index.removePath('note-a.md');
    expect(index.size).toBe(1);
    expect(index.resolve('note-a')).toBeNull();
    expect(index.resolve('note-b')).toBe('note-b.md');
  });

  it('should handle removing non-existent paths gracefully', async () => {
    const fs = new VirtualFileSystemAdapter({
      'note-a.md': '# Note A',
    });

    const index = await NoteIndex.build(fs);
    index.removePath('nonexistent.md');
    expect(index.size).toBe(1);
  });

  it('should update name-to-paths map correctly on remove', async () => {
    const fs = new VirtualFileSystemAdapter({
      'folder-a': { 'same-name.md': '# A' },
      'folder-b': { 'same-name.md': '# B' },
    });

    const index = await NoteIndex.build(fs);
    expect(index.getPathsByName('same-name')).toHaveLength(2);

    index.removePath('folder-a/same-name.md');
    expect(index.getPathsByName('same-name')).toHaveLength(1);
    expect(index.getPathsByName('same-name')[0]).toBe('folder-b/same-name.md');
  });

  it('should remove name entry when last path is removed', async () => {
    const fs = new VirtualFileSystemAdapter({
      'unique-note.md': '# Unique',
    });

    const index = await NoteIndex.build(fs);
    expect(index.getPathsByName('unique-note')).toHaveLength(1);

    index.removePath('unique-note.md');
    expect(index.getPathsByName('unique-note')).toHaveLength(0);
  });
});

