import { describe, it, expect, beforeEach } from 'vitest';
import { z } from 'zod';
import { VirtualFileSystemAdapter } from '@petroglyph/fs';
import { createCave } from '../cave';
import { InvalidFrontmatterError } from '../errors';

describe('TypedNotesNamespace', () => {
  let fs: VirtualFileSystemAdapter;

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
    fs = new VirtualFileSystemAdapter({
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
      const books = await cave.notes.typed(bookSchema).listAll();

      expect(books).toHaveLength(2);
      expect(books.map((b) => b.frontmatter.title).sort()).toEqual([
        '1984',
        'The Great Gatsby',
      ]);
    });

    it('should filter out notes that do not match schema', async () => {
      const cave = await createCave({ fileSystem: fs });
      const articles = await cave.notes.typed(articleSchema).listAll();

      // Should have 2 articles: one in Books/ (not-a-book.md) and one in Articles/
      expect(articles).toHaveLength(2);
      expect(articles.every((a) => a.frontmatter.type === 'article')).toBe(true);
    });

    it('should have properly typed frontmatter', async () => {
      const cave = await createCave({ fileSystem: fs });
      const books = await cave.notes.typed(bookSchema).listAll();

      const gatsby = books.find((b) => b.frontmatter.title === 'The Great Gatsby');
      expect(gatsby).toBeDefined();

      // TypeScript should know these types
      const title: string = gatsby!.frontmatter.title;
      const author: string = gatsby!.frontmatter.author;
      const year: number | undefined = gatsby!.frontmatter.year;

      expect(title).toBe('The Great Gatsby');
      expect(author).toBe('F. Scott Fitzgerald');
      expect(year).toBe(1925);
    });

    it('should return empty array when no notes match', async () => {
      const customSchema = z.object({
        type: z.literal('podcast'),
        episode: z.number(),
      });

      const cave = await createCave({ fileSystem: fs });
      const podcasts = await cave.notes.typed(customSchema).listAll();

      expect(podcasts).toHaveLength(0);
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
      const results = await cave.notes.typed(bookSchema).search('classic');

      expect(results).toHaveLength(1);
      expect(results[0]!.frontmatter.title).toBe('The Great Gatsby');
    });

    it('should return empty array when search matches non-typed notes', async () => {
      const cave = await createCave({ fileSystem: fs });
      // Search for content that only exists in the article
      const results = await cave.notes.typed(bookSchema).search('AI in 2024');

      expect(results).toHaveLength(0);
    });

    it('should search in filename and content by default', async () => {
      const cave = await createCave({ fileSystem: fs });
      const results = await cave.notes.typed(bookSchema).search('book');

      // Should match book-1 and book-2 (both have 'book' in filename)
      expect(results).toHaveLength(2);
    });

    it('should support search options', async () => {
      const cave = await createCave({ fileSystem: fs });
      const results = await cave.notes.typed(articleSchema).search('article', {
        filenameOnly: true,
      });

      // Only article-1.md has 'article' in the filename
      expect(results).toHaveLength(1);
      expect(results[0]!.path).toBe('Articles/article-1.md');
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
      const books = await cave.notes.typed(schema).listAll();

      expect(books).toHaveLength(2);

      const gatsby = books.find((b) => b.frontmatter.title === 'The Great Gatsby');
      expect(gatsby!.frontmatter.year).toBe(1925);
      expect(gatsby!.frontmatter.isbn).toBeUndefined();
    });

    it('should work with union types', async () => {
      const contentSchema = z.object({
        type: z.enum(['book', 'article']),
        title: z.string(),
      });

      const cave = await createCave({ fileSystem: fs });
      const content = await cave.notes.typed(contentSchema).listAll();

      // Should match both books (2) and articles (2) = 4 total
      // Note: book-2 has title as string now, so should match
      expect(content.length).toBeGreaterThanOrEqual(4);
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
      const books = await cave.notes.typed(schemaWithTags).listAll();

      const taggedBook = books.find((b) => b.frontmatter.title === 'Tagged Book');
      expect(taggedBook).toBeDefined();
      expect(taggedBook!.frontmatter.tags).toEqual(['fiction', 'classic']);
    });
  });

  describe('Type inference', () => {
    it('should infer correct types from Zod schema', async () => {
      const cave = await createCave({ fileSystem: fs });
      const books = await cave.notes.typed(bookSchema).listAll();

      // This test is mainly for TypeScript type checking
      // At runtime, we just verify the structure
      if (books.length > 0) {
        const book = books[0]!;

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

