import { describe, it, expect, beforeEach } from 'bun:test';
import { z } from 'zod';
import { VirtualFileSystem } from '@petroglyph/fs';
import { createCave } from '../cave';
import { InvalidFrontmatterError } from '@petroglyph/utils/frontmatter';

describe('TypedNotesNamespace', () => {
  let fs: VirtualFileSystem;

  // Define test schemas
  const bookSchema = z.object({
    type: z.literal('book'),
    title: z.string(),
    author: z.string(),
    year: z.number().optional(),
  });

  const articleSchema = z.object({
    type: z.literal('article'),
    title: z.string(),
    publication: z.string(),
  });

  beforeEach(() => {
    fs = new VirtualFileSystem({
      'Books': {
        'book-1.md': `---
type: book
title: The Great Gatsby
author: F. Scott Fitzgerald
year: 1925
---
# The Great Gatsby

A classic American novel.`,
        'book-2.md': `---
type: book
title: "1984"
author: George Orwell
---
# 1984

Dystopian masterpiece.`,
        'not-a-book.md': `---
type: article
title: Some Article
publication: Tech Weekly
---
This is an article, not a book.`,
      },
      'Articles': {
        'article-1.md': `---
type: article
title: AI in 2024
publication: Tech Weekly
---
Article about AI.`,
      },
      'Mixed': {
        'incomplete.md': `---
title: Missing Type
---
This note is missing the type field.`,
        'no-frontmatter.md': `# Plain Note

No frontmatter here.`,
      },
    });
  });

  describe('typed().listAll()', () => {
    it('should list only notes matching the schema', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(bookSchema).listAll();

      expect(result.items).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.items.map((b) => b.frontmatter.title).sort()).toEqual([
        '1984',
        'The Great Gatsby',
      ]);
    });

    it('should filter out notes that do not match schema', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(articleSchema).listAll();

      // Should have 2 articles: one in Books/ (not-a-book.md) and one in Articles/
      expect(result.items).toHaveLength(2);
      expect(result.items.every((a) => a.frontmatter.type === 'article')).toBe(true);
    });

    it('should have properly typed frontmatter', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(bookSchema).listAll();

      const gatsby = result.items.find((b) => b.frontmatter.title === 'The Great Gatsby');
      expect(gatsby).toBeDefined();

      // TypeScript should know these types
      const title: string = gatsby!.frontmatter.title;
      const author: string = gatsby!.frontmatter.author;
      const year: number | undefined = gatsby!.frontmatter.year;

      expect(title).toBe('The Great Gatsby');
      expect(author).toBe('F. Scott Fitzgerald');
      expect(year).toBe(1925);
    });

    it('should return empty result when no notes match', async () => {
      const customSchema = z.object({
        type: z.literal('podcast'),
        episode: z.number(),
      });

      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(customSchema).listAll();

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should support pagination', async () => {
      const cave = await createCave({ fileSystem: fs });

      const page1 = await cave.notes.typed(bookSchema).listAll({ limit: 1 });
      expect(page1.items).toHaveLength(1);
      expect(page1.total).toBe(2);
      expect(page1.hasMore).toBe(true);

      const page2 = await cave.notes.typed(bookSchema).listAll({ cursor: page1.nextCursor });
      expect(page2.items).toHaveLength(1);
      expect(page2.hasMore).toBe(false);
    });
  });

  describe('typed().get()', () => {
    it('should get a note and validate its frontmatter', async () => {
      const cave = await createCave({ fileSystem: fs });
      const book = await cave.notes.typed(bookSchema).get('Books/book-1.md');

      expect(book.frontmatter.type).toBe('book');
      expect(book.frontmatter.title).toBe('The Great Gatsby');
      expect(book.frontmatter.author).toBe('F. Scott Fitzgerald');
    });

    it('should throw InvalidFrontmatterError when note does not match schema', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(
        cave.notes.typed(bookSchema).get('Books/not-a-book.md')
      ).rejects.toThrow(InvalidFrontmatterError);
    });

    it('should throw InvalidFrontmatterError for notes without required fields', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(
        cave.notes.typed(bookSchema).get('Mixed/incomplete.md')
      ).rejects.toThrow(InvalidFrontmatterError);
    });

    it('should throw InvalidFrontmatterError for notes without frontmatter', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(
        cave.notes.typed(bookSchema).get('Mixed/no-frontmatter.md')
      ).rejects.toThrow(InvalidFrontmatterError);
    });

    it('should support wikilink syntax', async () => {
      const cave = await createCave({ fileSystem: fs });
      const book = await cave.notes.typed(bookSchema).get('[[Books/book-2]]');

      expect(book.frontmatter.title).toBe('1984');
    });

    it('should support nearest option', async () => {
      // Create a more complex scenario with duplicates
      fs.writeTextFile('OtherFolder/book-1.md', `---
type: book
title: Different Book
author: Other Author
---
Different content.`);

      const cave = await createCave({ fileSystem: fs });
      const book = await cave.notes.typed(bookSchema).get('book-1', {
        nearest: 'Books/book-2.md',
      });

      expect(book.frontmatter.title).toBe('The Great Gatsby');
    });
  });

  describe('typed().search()', () => {
    it('should search only within notes matching the schema', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(bookSchema).search('classic');

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.note.frontmatter.title).toBe('The Great Gatsby');
    });

    it('should return empty result when search matches non-typed notes', async () => {
      const cave = await createCave({ fileSystem: fs });
      // Search for content that only exists in the article
      const result = await cave.notes.typed(bookSchema).search('AI in 2024');

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should search in filename and content by default', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(bookSchema).search('book');

      // Should match book-1 and book-2 (both have 'book' in filename)
      expect(result.items).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it('should support search options', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(articleSchema).search('article', {
        filenameOnly: true,
      });

      // Only article-1.md has 'article' in the filename
      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.note.path).toBe('Articles/article-1.md');
    });

    it('should support pagination for search results', async () => {
      const cave = await createCave({ fileSystem: fs });

      const page1 = await cave.notes.typed(bookSchema).search('book', { limit: 1 });
      expect(page1.items).toHaveLength(1);
      expect(page1.total).toBe(2);
      expect(page1.hasMore).toBe(true);

      const page2 = await cave.notes.typed(bookSchema).search('book', { cursor: page1.nextCursor });
      expect(page2.items).toHaveLength(1);
      expect(page2.hasMore).toBe(false);
    });

    it('should preserve score and matches from parent search', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(bookSchema).search('classic');

      expect(result.items).toHaveLength(1);

      const searchResult = result.items[0]!;
      expect(searchResult.score).toBeDefined();
      expect(searchResult.score).toBeGreaterThan(0);
      expect(searchResult.matches).toBeDefined();
      expect(searchResult.matches.length).toBeGreaterThan(0);
    });
  });

  describe('Schema with complex types', () => {
    it('should work with optional fields', async () => {
      const schema = z.object({
        type: z.literal('book'),
        title: z.string(),
        author: z.string(),
        year: z.number().optional(),
        isbn: z.string().optional(),
      });

      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(schema).listAll();

      expect(result.items).toHaveLength(2);

      const gatsby = result.items.find((b) => b.frontmatter.title === 'The Great Gatsby');
      expect(gatsby!.frontmatter.year).toBe(1925);
      expect(gatsby!.frontmatter.isbn).toBeUndefined();
    });

    it('should work with union types', async () => {
      const contentSchema = z.object({
        type: z.enum(['book', 'article']),
        title: z.string(),
      });

      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(contentSchema).listAll();

      // Should match both books (2) and articles (2) = 4 total
      // Note: book-2 has title as string now, so should match
      expect(result.items.length).toBeGreaterThanOrEqual(4);
    });

    it('should work with array fields', async () => {
      // Add a note with array in frontmatter
      await fs.writeTextFile(
        'Books/book-with-tags.md',
        `---
type: book
title: Tagged Book
author: Someone
tags:
  - fiction
  - classic
---
Content.`
      );

      const schemaWithTags = z.object({
        type: z.literal('book'),
        title: z.string(),
        author: z.string(),
        tags: z.array(z.string()).optional(),
      });

      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(schemaWithTags).listAll();

      const taggedBook = result.items.find((b) => b.frontmatter.title === 'Tagged Book');
      expect(taggedBook).toBeDefined();
      expect(taggedBook!.frontmatter.tags).toEqual(['fiction', 'classic']);
    });
  });

  describe('Type inference', () => {
    it('should infer correct types from Zod schema', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.notes.typed(bookSchema).listAll();

      // This test is mainly for TypeScript type checking
      // At runtime, we just verify the structure
      if (result.items.length > 0) {
        const book = result.items[0]!;

        // These assignments should compile without errors
        const frontmatter: {
          type: 'book';
          title: string;
          author: string;
          year?: number;
        } = book.frontmatter;

        expect(frontmatter.type).toBe('book');
        expect(typeof frontmatter.title).toBe('string');
        expect(typeof frontmatter.author).toBe('string');
      }
    });
  });
});

