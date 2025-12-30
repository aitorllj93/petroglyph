import { describe, it, expect, beforeEach } from 'bun:test';
import { VirtualFileSystem } from '@petroglyph/fs';
import { RawContentRenderer, RemarkRenderer } from '@petroglyph/renderer';
import { createCave } from '../cave';
import {
  NoteNotFoundError,
  NoteExistsError,
  AmbiguousNoteError,
  RendererNotConfiguredError,
} from '../errors';

describe('NotesNamespace', () => {
  let fs: VirtualFileSystem;

  beforeEach(() => {
    fs = new VirtualFileSystem({
      'Notes': {
        'my-note.md': `---
title: My Note
tags: [important, test]
---
# My Note

This is the content of my note.`,
        'another-note.md': `---
title: Another Note
author: John Doe
---
# Another Note

Some other content here.`,
        'nested': {
          'deep-note.md': `---
title: Deep Note
---
Content in a nested folder.`,
        },
      },
      'Journal': {
        'my-note.md': `---
title: Journal Entry
date: 2024-01-15
---
A journal entry with the same name as another note.`,
      },
      'no-frontmatter.md': `# Plain Note

This note has no frontmatter at all.`,
    });
  });

  describe('listAll()', () => {
    it('should list all markdown notes in the cave', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.listAll();

      expect(result.items).toHaveLength(5);
      expect(result.total).toBe(5);
      expect(result.hasMore).toBe(false);
      expect(result.items.map((n) => n.name).sort()).toEqual([
        'another-note',
        'deep-note',
        'my-note',
        'my-note',
        'no-frontmatter',
      ]);
    });

    it('should parse frontmatter correctly', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.listAll();

      const myNote = result.items.find((n) => n.path === 'Notes/my-note.md');
      expect(myNote).toBeDefined();
      expect(myNote!.frontmatter).toEqual({
        title: 'My Note',
        tags: ['important', 'test'],
      });
    });

    it('should handle notes without frontmatter', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.listAll();

      const plainNote = result.items.find((n) => n.name === 'no-frontmatter');
      expect(plainNote).toBeDefined();
      expect(plainNote!.frontmatter).toEqual({});
      expect(plainNote!.content).toContain('# Plain Note');
    });

    it('should return empty result for empty vault', async () => {
      const emptyFs = new VirtualFileSystem();
      const cave = await createCave({ fileSystem: emptyFs });
      const result = await cave.notes.listAll();

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
      expect(result.hasMore).toBe(false);
    });

    it('should support offset-based pagination', async () => {
      const cave = await createCave({ fileSystem: fs });

      const page1 = await cave.notes.listAll({ limit: 2 });
      expect(page1.items).toHaveLength(2);
      expect(page1.total).toBe(5);
      expect(page1.hasMore).toBe(true);
      expect(page1.nextCursor).toBeDefined();

      const page2 = await cave.notes.listAll({ offset: 2, limit: 2 });
      expect(page2.items).toHaveLength(2);
      expect(page2.hasMore).toBe(true);

      const page3 = await cave.notes.listAll({ offset: 4, limit: 2 });
      expect(page3.items).toHaveLength(1);
      expect(page3.hasMore).toBe(false);
      expect(page3.nextCursor).toBeUndefined();
    });

    it('should support cursor-based pagination', async () => {
      const cave = await createCave({ fileSystem: fs });

      const page1 = await cave.notes.listAll({ limit: 2 });
      expect(page1.items).toHaveLength(2);
      expect(page1.nextCursor).toBeDefined();

      const page2 = await cave.notes.listAll({ cursor: page1.nextCursor, limit: 2 });
      expect(page2.items).toHaveLength(2);
      expect(page2.nextCursor).toBeDefined();

      const page3 = await cave.notes.listAll({ cursor: page2.nextCursor, limit: 2 });
      expect(page3.items).toHaveLength(1);
      expect(page3.hasMore).toBe(false);
    });

    it('should return all items when no limit is specified', async () => {
      const cave = await createCave({ fileSystem: fs });

      const result = await cave.notes.listAll({ offset: 2 });
      expect(result.items).toHaveLength(3);
      expect(result.total).toBe(5);
      expect(result.hasMore).toBe(false);
    });
  });

  describe('get()', () => {
    it('should get a note by full path', async () => {
      const cave = await createCave({ fileSystem: fs });
      const note = await cave.notes.get('Notes/my-note.md');

      expect(note.id).toBe('Notes/my-note.md');
      expect(note.name).toBe('my-note');
      expect(note.frontmatter.title).toBe('My Note');
    });

    it('should get a note by path without extension', async () => {
      const cave = await createCave({ fileSystem: fs });
      const note = await cave.notes.get('Notes/my-note');

      expect(note.name).toBe('my-note');
    });

    it('should get a note by wikilink format', async () => {
      const cave = await createCave({ fileSystem: fs });
      const note = await cave.notes.get('[[Notes/my-note]]');

      expect(note.name).toBe('my-note');
    });

    it('should get a note by wikilink with full path', async () => {
      const cave = await createCave({ fileSystem: fs });
      const note = await cave.notes.get('[[Notes/nested/deep-note]]');

      expect(note.name).toBe('deep-note');
    });

    it('should throw NoteNotFoundError for non-existent note', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(cave.notes.get('nonexistent.md')).rejects.toThrow(NoteNotFoundError);
    });

    it('should throw AmbiguousNoteError when multiple notes match by name', async () => {
      const cave = await createCave({ fileSystem: fs });

      // 'my-note' exists in both Notes/ and Journal/
      await expect(cave.notes.get('my-note')).rejects.toThrow(AmbiguousNoteError);
    });

    it('should resolve ambiguous notes using nearest option', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.get('my-note', {
        nearest: 'Journal/other-note.md',
      });

      expect(note.path).toBe('Journal/my-note.md');
    });

    it('should resolve to closest note when using nearest', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.get('my-note', {
        nearest: 'Notes/another-note.md',
      });

      expect(note.path).toBe('Notes/my-note.md');
    });

    it('should include content without frontmatter', async () => {
      const cave = await createCave({ fileSystem: fs });
      const note = await cave.notes.get('Notes/my-note.md');

      expect(note.content).not.toContain('---');
      expect(note.content).toContain('# My Note');
    });

    it('should include raw content with frontmatter', async () => {
      const cave = await createCave({ fileSystem: fs });
      const note = await cave.notes.get('Notes/my-note.md');

      expect(note.rawContent).toContain('---');
      expect(note.rawContent).toContain('title: My Note');
    });
  });

  describe('search()', () => {
    it('should search notes by filename', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.search('deep');

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.note.name).toBe('deep-note');
      expect(result.total).toBe(1);
    });

    it('should search notes by content', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.search('journal entry');

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.note.path).toBe('Journal/my-note.md');
    });

    it('should search both filename and content by default', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.search('note');

      // Should match multiple notes (in filename or content)
      expect(result.items.length).toBeGreaterThan(1);
      expect(result.total).toBeGreaterThan(1);
    });

    it('should search only in filenames when specified', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.search('note', { filenameOnly: true });

      // All notes have 'note' in their filename
      expect(result.items.length).toBeGreaterThan(0);
    });

    it('should search only in content when specified', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.search('nested folder', { contentOnly: true });

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.note.name).toBe('deep-note');
    });

    it('should be case-insensitive by default', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.search('JOURNAL');

      expect(result.items.length).toBeGreaterThan(0);
    });

    it('should support case-sensitive search', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.search('JOURNAL', { caseSensitive: true });

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should return empty result when no matches', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.search('xyznonexistent');

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
      expect(result.hasMore).toBe(false);
    });

    it('should support pagination for search results', async () => {
      const cave = await createCave({ fileSystem: fs });

      // Search for 'note' which matches multiple files
      const allResults = await cave.notes.search('note');
      const totalMatches = allResults.total;

      // Get first page
      const page1 = await cave.notes.search('note', { limit: 2 });
      expect(page1.items).toHaveLength(2);
      expect(page1.total).toBe(totalMatches);
      expect(page1.hasMore).toBe(totalMatches > 2);

      if (page1.hasMore) {
        // Get second page using cursor
        const page2 = await cave.notes.search('note', { cursor: page1.nextCursor, limit: 2 });
        expect(page2.items.length).toBeGreaterThan(0);
        expect(page2.total).toBe(totalMatches);
      }
    });

    it('should return score and matches in search results', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.search('deep');

      expect(result.items).toHaveLength(1);

      const searchResult = result.items[0]!;
      expect(searchResult.score).toBeDefined();
      expect(searchResult.score).toBeGreaterThan(0);
      expect(searchResult.matches).toBeDefined();
      expect(searchResult.matches.length).toBeGreaterThan(0);

      // Should have match in filename
      const filenameMatch = searchResult.matches.find((m) => m.field === 'filename');
      expect(filenameMatch).toBeDefined();
      expect(filenameMatch!.text).toBe('deep');
    });

    it('should return content matches with correct positions', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.search('nested folder', { contentOnly: true });

      expect(result.items).toHaveLength(1);

      const searchResult = result.items[0]!;
      const contentMatch = searchResult.matches.find((m) => m.field === 'content');
      expect(contentMatch).toBeDefined();
      expect(contentMatch!.start).toBeGreaterThanOrEqual(0);
      expect(contentMatch!.end).toBeGreaterThan(contentMatch!.start);
    });
  });

  describe('create()', () => {
    it('should create a new note', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.create('new-note.md', 'Hello World!');

      expect(note.name).toBe('new-note');
      expect(note.content).toBe('Hello World!');

      // Verify it was written to the filesystem
      expect(await fs.exists('new-note.md')).toBe(true);
    });

    it('should create a note with frontmatter', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.create('new-note.md', 'Content', {
        title: 'New Note',
        tags: ['test'],
      });

      expect(note.frontmatter).toEqual({
        title: 'New Note',
        tags: ['test'],
      });

      const rawContent = await fs.readTextFile('new-note.md');
      expect(rawContent).toContain('---');
      expect(rawContent).toContain('title: New Note');
    });

    it('should create note in nested directory', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.create('New/Folder/note.md', 'Nested content');

      expect(note.path).toBe('New/Folder/note.md');
      expect(await fs.exists('New/Folder/note.md')).toBe(true);
    });

    it('should add .md extension if missing', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.create('no-extension', 'Content');

      expect(note.path).toBe('no-extension.md');
    });

    it('should throw NoteExistsError if note already exists', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(
        cave.notes.create('Notes/my-note.md', 'New content')
      ).rejects.toThrow(NoteExistsError);
    });

    it('should overwrite existing note when overwrite option is true', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.create(
        'Notes/my-note.md',
        'Overwritten content',
        { title: 'Overwritten' },
        { overwrite: true }
      );

      expect(note.content).toBe('Overwritten content');
      expect(note.frontmatter.title).toBe('Overwritten');
    });
  });

  describe('update()', () => {
    it('should update note content', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.update('Notes/my-note.md', 'Updated content');

      expect(note.content).toBe('Updated content');
    });

    it('should preserve frontmatter when only updating content', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.update('Notes/my-note.md', 'New content');

      expect(note.frontmatter.title).toBe('My Note');
      expect(note.frontmatter.tags).toEqual(['important', 'test']);
    });

    it('should replace frontmatter when provided', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.update('Notes/my-note.md', 'Content', {
        title: 'Updated Title',
      });

      expect(note.frontmatter).toEqual({ title: 'Updated Title' });
    });

    it('should merge frontmatter when mergeFrontmatter option is true', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.update(
        'Notes/my-note.md',
        'Content',
        { author: 'Jane' },
        { mergeFrontmatter: true }
      );

      expect(note.frontmatter.title).toBe('My Note');
      expect(note.frontmatter.author).toBe('Jane');
    });

    it('should throw NoteNotFoundError for non-existent note', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(
        cave.notes.update('nonexistent.md', 'Content')
      ).rejects.toThrow(NoteNotFoundError);
    });

    it('should update note resolved by name', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.update('another-note', 'Updated!');

      expect(note.content).toBe('Updated!');
      expect(note.path).toBe('Notes/another-note.md');
    });
  });

  describe('delete()', () => {
    it('should delete a note', async () => {
      const cave = await createCave({ fileSystem: fs });

      await cave.notes.delete('Notes/my-note.md');

      expect(await fs.exists('Notes/my-note.md')).toBe(false);
    });

    it('should delete note by name', async () => {
      const cave = await createCave({ fileSystem: fs });

      await cave.notes.delete('another-note');

      expect(await fs.exists('Notes/another-note.md')).toBe(false);
    });

    it('should throw NoteNotFoundError for non-existent note', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(cave.notes.delete('nonexistent.md')).rejects.toThrow(NoteNotFoundError);
    });
  });

  describe('render()', () => {
    it('should render a note when renderer is configured', async () => {
      const cave = await createCave({
        fileSystem: fs,
        renderer: new RawContentRenderer(),
      });

      const note = await cave.notes.get('Notes/my-note.md');
      const result = await cave.notes.render(note);

      expect(result.content).toContain('# My Note');
      expect(result.metadata.hasFrontmatter).toBe(true);
    });

    it('should throw RendererNotConfiguredError when no renderer', async () => {
      const cave = await createCave({ fileSystem: fs });

      const note = await cave.notes.get('Notes/my-note.md');

      await expect(cave.notes.render(note)).rejects.toThrow(RendererNotConfiguredError);
    });

    it('should auto-configure RemarkRenderer with file system resolvers', async () => {
      const renderer = new RemarkRenderer();

      // Before createCave, renderer is not configured
      expect(renderer.isConfigured).toBe(false);

      const cave = await createCave({
        fileSystem: fs,
        renderer,
      });

      // After createCave, renderer should be auto-configured
      expect(renderer.isConfigured).toBe(true);

      const note = await cave.notes.get('Notes/my-note.md');
      const result = await cave.notes.render(note);

      // Should render with WikiLinks transformed
      expect(result.content).toContain('<h1>');
    });

    it('should render WikiLinks with RemarkRenderer', async () => {
      const fsWithLinks = new VirtualFileSystem({
        'note-with-links.md': `---
title: Links Test
---
# Test Note

Check [[another-note]] and see ![[image.png]].
`,
        'another-note.md': `# Another Note`,
      });

      const cave = await createCave({
        fileSystem: fsWithLinks,
        renderer: new RemarkRenderer({ sanitize: false }),
      });

      const note = await cave.notes.get('note-with-links.md');
      const result = await cave.notes.render(note);

      // WikiLinks should be transformed to anchor tags
      expect(result.content).toContain('<a');
      expect(result.content).toContain('obsidian-internal-link');

      // Embeds should be transformed
      expect(result.content).toContain('obsidian-embed');
    });
  });

  describe('metadata', () => {
    it('should extract metadata when loading notes', async () => {
      const fsWithContent = new VirtualFileSystem({
        'test.md': `---
title: Test
---
# Heading

This note has [[a link]] and #tag.

- List item 1
- [ ] Task item
`,
      });

      const cave = await createCave({ fileSystem: fsWithContent });
      const note = await cave.notes.get('test.md');

      expect(note.metadata).toBeDefined();
      expect(note.metadata.headings).toHaveLength(1);
      expect(note.metadata.headings[0]!.text).toBe('Heading');
      expect(note.metadata.links.length).toBeGreaterThan(0);
      expect(note.metadata.tags).toHaveLength(1);
      expect(note.metadata.tags[0]!.tag).toBe('tag');
      expect(note.metadata.listItems.length).toBeGreaterThan(0);
    });
  });

  describe('autoRefresh', () => {
    it('should not update index automatically by default', async () => {
      const testFs = new VirtualFileSystem({
        'existing.md': '# Existing',
      });

      const cave = await createCave({ fileSystem: testFs });

      // Create a new note
      await cave.notes.create('new-note.md', 'New content');

      // Without autoRefresh, the renderer resolvers won't find the new note
      // (This is by design - user needs to call refresh())
      expect(await testFs.exists('new-note.md')).toBe(true);
    });

    it('should update index automatically when autoRefresh is true', async () => {
      const testFs = new VirtualFileSystem({
        'existing.md': '# Existing\n\nLink to [[new-note]]',
      });

      const cave = await createCave({
        fileSystem: testFs,
        autoRefresh: true,
        renderer: new RemarkRenderer(),
      });

      // Create a new note
      await cave.notes.create('new-note.md', 'New content');

      // With autoRefresh, the index should be updated
      // Rendering should now find the new note
      const existing = await cave.notes.get('existing.md');
      const result = await cave.notes.render(existing);

      // The link should resolve (not be marked as unresolved)
      expect(result.content).not.toContain('is-unresolved');
    });

    it('should update index on delete when autoRefresh is true', async () => {
      const testFs = new VirtualFileSystem({
        'source.md': '# Source\n\nLink to [[target]]',
        'target.md': '# Target',
      });

      const cave = await createCave({
        fileSystem: testFs,
        autoRefresh: true,
        renderer: new RemarkRenderer(),
      });

      // Initially the link resolves
      let source = await cave.notes.get('source.md');
      let result = await cave.notes.render(source);
      expect(result.content).not.toContain('is-unresolved');

      // Delete the target note
      await cave.notes.delete('target.md');

      // Now the link should be unresolved
      source = await cave.notes.get('source.md');
      result = await cave.notes.render(source);
      expect(result.content).toContain('is-unresolved');
    });

    it('should require manual refresh() without autoRefresh', async () => {
      const testFs = new VirtualFileSystem({
        'source.md': '# Source\n\nLink to [[new-note]]',
      });

      const cave = await createCave({
        fileSystem: testFs,
        autoRefresh: false, // explicit false
        renderer: new RemarkRenderer(),
      });

      // Link is unresolved initially
      let source = await cave.notes.get('source.md');
      let result = await cave.notes.render(source);
      expect(result.content).toContain('is-unresolved');

      // Create the note
      await cave.notes.create('new-note.md', 'New!');

      // Still unresolved because we didn't refresh
      source = await cave.notes.get('source.md');
      result = await cave.notes.render(source);
      expect(result.content).toContain('is-unresolved');

      // After refresh, it should resolve
      await cave.refresh();
      source = await cave.notes.get('source.md');
      result = await cave.notes.render(source);
      expect(result.content).not.toContain('is-unresolved');
    });
  });
});

