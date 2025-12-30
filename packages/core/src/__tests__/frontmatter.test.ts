import { describe, it, expect } from 'bun:test';
import { parseFrontmatter, serializeFrontmatter } from '../utils/frontmatter';
import { InvalidFrontmatterError } from '../errors';

describe('Frontmatter Utilities', () => {
  describe('parseFrontmatter()', () => {
    it('should parse simple frontmatter', () => {
      const content = `---
title: My Note
author: John Doe
---
# Content

Body text here.`;

      const result = parseFrontmatter(content);

      expect(result.hasFrontmatter).toBe(true);
      expect(result.frontmatter).toEqual({
        title: 'My Note',
        author: 'John Doe',
      });
      expect(result.content).toBe('# Content\n\nBody text here.');
    });

    it('should parse frontmatter with numbers', () => {
      const content = `---
year: 2024
rating: 4.5
count: 0
---
Content`;

      const result = parseFrontmatter(content);

      expect(result.frontmatter.year).toBe(2024);
      expect(result.frontmatter.rating).toBe(4.5);
      expect(result.frontmatter.count).toBe(0);
    });

    it('should parse frontmatter with booleans', () => {
      const content = `---
published: true
draft: false
---
Content`;

      const result = parseFrontmatter(content);

      expect(result.frontmatter.published).toBe(true);
      expect(result.frontmatter.draft).toBe(false);
    });

    it('should parse frontmatter with inline arrays', () => {
      const content = `---
tags: [one, two, three]
numbers: [1, 2, 3]
---
Content`;

      const result = parseFrontmatter(content);

      expect(result.frontmatter.tags).toEqual(['one', 'two', 'three']);
      expect(result.frontmatter.numbers).toEqual([1, 2, 3]);
    });

    it('should parse frontmatter with multiline arrays', () => {
      const content = `---
tags:
  - first
  - second
  - third
---
Content`;

      const result = parseFrontmatter(content);

      expect(result.frontmatter.tags).toEqual(['first', 'second', 'third']);
    });

    it('should parse quoted strings', () => {
      const content = `---
title: "Quoted Title"
subtitle: 'Single Quoted'
---
Content`;

      const result = parseFrontmatter(content);

      expect(result.frontmatter.title).toBe('Quoted Title');
      expect(result.frontmatter.subtitle).toBe('Single Quoted');
    });

    it('should parse null values', () => {
      const content = `---
empty: null
tilde: ~
---
Content`;

      const result = parseFrontmatter(content);

      expect(result.frontmatter.empty).toBeNull();
      expect(result.frontmatter.tilde).toBeNull();
    });

    it('should treat blank values followed by array items as arrays', () => {
      const content = `---
items:
  - one
  - two
---
Content`;

      const result = parseFrontmatter(content);

      expect(result.frontmatter.items).toEqual(['one', 'two']);
    });

    it('should handle content without frontmatter', () => {
      const content = `# Just a Heading

Some content without frontmatter.`;

      const result = parseFrontmatter(content);

      expect(result.hasFrontmatter).toBe(false);
      expect(result.frontmatter).toEqual({});
      expect(result.content).toBe(content);
    });

    it('should handle empty frontmatter', () => {
      const content = `---
---
Content after empty frontmatter.`;

      const result = parseFrontmatter(content);

      expect(result.hasFrontmatter).toBe(true);
      expect(result.frontmatter).toEqual({});
      expect(result.content).toBe('Content after empty frontmatter.');
    });

    it('should handle empty content', () => {
      const content = '';

      const result = parseFrontmatter(content);

      expect(result.hasFrontmatter).toBe(false);
      expect(result.frontmatter).toEqual({});
      expect(result.content).toBe('');
    });

    it('should handle frontmatter-only content', () => {
      const content = `---
title: Only Frontmatter
---
`;

      const result = parseFrontmatter(content);

      expect(result.hasFrontmatter).toBe(true);
      expect(result.frontmatter.title).toBe('Only Frontmatter');
      expect(result.content).toBe('');
    });

    it('should not confuse horizontal rules with frontmatter', () => {
      const content = `Some content first.

---

More content after the horizontal rule.`;

      const result = parseFrontmatter(content);

      expect(result.hasFrontmatter).toBe(false);
      expect(result.content).toBe(content);
    });

    it('should handle Windows line endings', () => {
      const content = '---\r\ntitle: Windows\r\n---\r\nContent';

      const result = parseFrontmatter(content);

      expect(result.hasFrontmatter).toBe(true);
      expect(result.frontmatter.title).toBe('Windows');
    });
  });

  describe('serializeFrontmatter()', () => {
    it('should serialize simple frontmatter', () => {
      const frontmatter = {
        title: 'My Note',
        author: 'John Doe',
      };
      const content = '# Content';

      const result = serializeFrontmatter(frontmatter, content);

      expect(result).toBe(`---
title: My Note
author: John Doe
---
# Content`);
    });

    it('should serialize numbers', () => {
      const frontmatter = {
        year: 2024,
        rating: 4.5,
      };

      const result = serializeFrontmatter(frontmatter, 'Content');

      expect(result).toContain('year: 2024');
      expect(result).toContain('rating: 4.5');
    });

    it('should serialize booleans', () => {
      const frontmatter = {
        published: true,
        draft: false,
      };

      const result = serializeFrontmatter(frontmatter, 'Content');

      expect(result).toContain('published: true');
      expect(result).toContain('draft: false');
    });

    it('should serialize arrays', () => {
      const frontmatter = {
        tags: ['one', 'two', 'three'],
      };

      const result = serializeFrontmatter(frontmatter, 'Content');

      expect(result).toContain('tags: ["one", "two", "three"]');
    });

    it('should serialize null values', () => {
      const frontmatter = {
        empty: null,
      };

      const result = serializeFrontmatter(frontmatter, 'Content');

      expect(result).toContain('empty: null');
    });

    it('should quote strings with special characters', () => {
      const frontmatter = {
        special: 'Contains: colon',
      };

      const result = serializeFrontmatter(frontmatter, 'Content');

      expect(result).toContain('special: "Contains: colon"');
    });

    it('should return content only when frontmatter is empty', () => {
      const frontmatter = {};
      const content = '# Just Content';

      const result = serializeFrontmatter(frontmatter, content);

      expect(result).toBe('# Just Content');
    });

    it('should handle empty content with frontmatter', () => {
      const frontmatter = { title: 'Empty Content' };
      const content = '';

      const result = serializeFrontmatter(frontmatter, content);

      expect(result).toBe(`---
title: Empty Content
---
`);
    });
  });

  describe('Round-trip parsing and serialization', () => {
    it('should preserve data through parse-serialize cycle', () => {
      const original = {
        title: 'Test Note',
        author: 'Jane Doe',
        year: 2024,
        published: true,
        tags: ['a', 'b', 'c'],
      };
      const content = '# Test Content';

      const serialized = serializeFrontmatter(original, content);
      const parsed = parseFrontmatter(serialized);

      expect(parsed.frontmatter).toEqual(original);
      expect(parsed.content).toBe(content);
    });
  });
});

