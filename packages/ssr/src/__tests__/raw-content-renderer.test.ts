import { describe, it, expect, beforeEach } from 'vitest';
import { RawContentRenderer } from '../renderers/raw-content-renderer';
import { FrontmatterParseError } from '../errors';

describe('RawContentRenderer', () => {
  let renderer: RawContentRenderer;

  beforeEach(() => {
    renderer = new RawContentRenderer();
  });

  describe('Basic Content Rendering', () => {
    it('should return plain text content unchanged', async () => {
      const content = 'Hello, World!';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });

    it('should return markdown content unchanged', async () => {
      const content = `# Heading

This is a paragraph with **bold** and *italic* text.

- List item 1
- List item 2

\`\`\`javascript
const x = 42;
\`\`\``;

      const result = await renderer.render(content);
      expect(result.content).toBe(content);
    });

    it('should handle empty content', async () => {
      const result = await renderer.render('');

      expect(result.content).toBe('');
      expect(result.metadata.hasFrontmatter).toBe(false);
    });

    it('should handle content with only whitespace', async () => {
      const content = '   \n\n\t\t  \n';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });
  });

  describe('Format Preservation', () => {
    it('should preserve leading whitespace', async () => {
      const content = '   Leading spaces';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });

    it('should preserve trailing whitespace', async () => {
      const content = 'Trailing spaces   ';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });

    it('should preserve multiple consecutive newlines', async () => {
      const content = 'Line 1\n\n\n\nLine 2';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });

    it('should preserve mixed tabs and spaces', async () => {
      const content = '\t  \t Mixed\t  indentation  \t';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });

    it('should preserve Windows-style line endings (CRLF)', async () => {
      const content = 'Line 1\r\nLine 2\r\nLine 3';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });

    it('should preserve special characters', async () => {
      const content = '!@#$%^&*()_+-=[]{}|;\':",./<>?`~';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });

    it('should preserve unicode characters', async () => {
      const content = '日本語 中文 한국어 العربية עברית 🎉🚀💻';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });

    it('should preserve emoji sequences', async () => {
      const content = '👨‍👩‍👧‍👦 👩🏽‍💻 🏳️‍🌈';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });
  });

  describe('Frontmatter Extraction', () => {
    it('should extract simple frontmatter', async () => {
      const content = `---
title: My Note
author: John Doe
---
Content here`;

      const result = await renderer.render(content);

      expect(result.content).toBe('Content here');
      expect(result.metadata.hasFrontmatter).toBe(true);
      expect(result.metadata.frontmatter).toEqual({
        title: 'My Note',
        author: 'John Doe',
      });
    });

    it('should extract frontmatter with various value types', async () => {
      const content = `---
title: My Note
count: 42
price: 19.99
published: true
draft: false
empty: null
---
Body`;

      const result = await renderer.render(content);

      expect(result.metadata.frontmatter).toEqual({
        title: 'My Note',
        count: 42,
        price: 19.99,
        published: true,
        draft: false,
        empty: null,
      });
    });

    it('should extract frontmatter with inline arrays', async () => {
      const content = `---
tags: [javascript, typescript, node]
numbers: [1, 2, 3]
---
Content`;

      const result = await renderer.render(content);

      expect(result.metadata.frontmatter?.tags).toEqual(['javascript', 'typescript', 'node']);
      expect(result.metadata.frontmatter?.numbers).toEqual([1, 2, 3]);
    });

    it('should extract frontmatter with multiline arrays', async () => {
      const content = `---
tags:
  - javascript
  - typescript
  - node
---
Content`;

      const result = await renderer.render(content);

      expect(result.metadata.frontmatter?.tags).toEqual(['javascript', 'typescript', 'node']);
    });

    it('should extract frontmatter with quoted strings', async () => {
      const content = `---
title: "Quoted: with colon"
desc: 'Single quoted'
---
Content`;

      const result = await renderer.render(content);

      expect(result.metadata.frontmatter).toEqual({
        title: 'Quoted: with colon',
        desc: 'Single quoted',
      });
    });

    it('should handle content without frontmatter', async () => {
      const content = 'Just regular content without frontmatter';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
      expect(result.metadata.hasFrontmatter).toBe(false);
      expect(result.metadata.frontmatter).toBeUndefined();
    });

    it('should not treat --- in middle of content as frontmatter', async () => {
      const content = `Regular content

---

More content after separator`;

      const result = await renderer.render(content);

      expect(result.content).toBe(content);
      expect(result.metadata.hasFrontmatter).toBe(false);
    });

    it('should handle frontmatter with empty values', async () => {
      const content = `---
title: null
description: ~
explicit_empty:
---
Content`;

      const result = await renderer.render(content);

      expect(result.metadata.frontmatter?.title).toBeNull();
      expect(result.metadata.frontmatter?.description).toBeNull();
      // A key with empty value followed by another key becomes empty array
      expect(result.metadata.frontmatter?.explicit_empty).toEqual([]);
    });

    it('should handle frontmatter with Windows line endings', async () => {
      const content = '---\r\ntitle: Test\r\n---\r\nContent';
      const result = await renderer.render(content);

      expect(result.metadata.hasFrontmatter).toBe(true);
      expect(result.metadata.frontmatter?.title).toBe('Test');
      expect(result.content).toBe('Content');
    });

    it('should preserve content after frontmatter exactly', async () => {
      const content = `---
title: Test
---
  Indented content
With multiple lines
  And varying indentation`;

      const result = await renderer.render(content);

      expect(result.content).toBe(`  Indented content
With multiple lines
  And varying indentation`);
    });
  });

  describe('extractFrontmatter Option', () => {
    it('should not extract frontmatter when extractFrontmatter is false', async () => {
      const content = `---
title: My Note
---
Content here`;

      const result = await renderer.render(content, { extractFrontmatter: false });

      expect(result.content).toBe(content);
      expect(result.metadata.hasFrontmatter).toBe(false);
      expect(result.metadata.frontmatter).toBeUndefined();
    });

    it('should extract frontmatter by default', async () => {
      const content = `---
title: My Note
---
Content`;

      const result = await renderer.render(content);

      expect(result.metadata.hasFrontmatter).toBe(true);
    });
  });

  describe('Sync vs Async Rendering', () => {
    it('should produce identical results for render() and renderSync()', async () => {
      const content = `---
title: Test
---
Content here`;

      const asyncResult = await renderer.render(content);
      const syncResult = renderer.renderSync(content);

      expect(asyncResult.content).toBe(syncResult.content);
      expect(asyncResult.metadata.frontmatter).toEqual(syncResult.metadata.frontmatter);
      expect(asyncResult.metadata.hasFrontmatter).toBe(syncResult.metadata.hasFrontmatter);
    });

    it('should work correctly in sync mode', () => {
      const content = 'Simple content';
      const result = renderer.renderSync(content);

      expect(result.content).toBe(content);
    });
  });

  describe('Metadata', () => {
    it('should include render time in metadata', async () => {
      const result = await renderer.render('Some content');

      expect(result.metadata.renderTime).toBeDefined();
      expect(typeof result.metadata.renderTime).toBe('number');
      expect(result.metadata.renderTime).toBeGreaterThanOrEqual(0);
    });

    it('should include hasFrontmatter flag', async () => {
      const withFrontmatter = await renderer.render(`---
title: Test
---
Content`);
      const withoutFrontmatter = await renderer.render('Just content');

      expect(withFrontmatter.metadata.hasFrontmatter).toBe(true);
      expect(withoutFrontmatter.metadata.hasFrontmatter).toBe(false);
    });
  });

  describe('Custom Frontmatter Parser', () => {
    it('should use custom frontmatter parser when provided', async () => {
      const customParser = (raw: string): Record<string, unknown> => {
        return { raw, custom: true };
      };

      const customRenderer = new RawContentRenderer({
        frontmatterParser: customParser,
      });

      const content = `---
title: Test
---
Content`;

      const result = await customRenderer.render(content);

      expect(result.metadata.frontmatter?.custom).toBe(true);
      expect(result.metadata.frontmatter?.raw).toBe('title: Test');
    });

    it('should propagate errors from custom parser', async () => {
      const failingParser = (): Record<string, unknown> => {
        throw new Error('Custom parser error');
      };

      const customRenderer = new RawContentRenderer({
        frontmatterParser: failingParser,
      });

      const content = `---
title: Test
---
Content`;

      await expect(customRenderer.render(content)).rejects.toThrow(FrontmatterParseError);
    });
  });

  describe('Error Handling', () => {
    it('should throw FrontmatterParseError with details on parse failure', async () => {
      const failingParser = (): Record<string, unknown> => {
        throw new Error('Parse failed');
      };

      const customRenderer = new RawContentRenderer({
        frontmatterParser: failingParser,
      });

      const content = `---
title: Test
---
Content`;

      try {
        await customRenderer.render(content);
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(FrontmatterParseError);
        const fmError = error as FrontmatterParseError;
        expect(fmError.rawFrontmatter).toBe('title: Test');
        expect(fmError.cause).toBeInstanceOf(Error);
        expect(fmError.message).toContain('Parse failed');
      }
    });
  });

  describe('Edge Cases', () => {
    it('should handle frontmatter-only content', async () => {
      const content = `---
title: Only Frontmatter
---`;

      const result = await renderer.render(content);

      expect(result.content).toBe('');
      expect(result.metadata.hasFrontmatter).toBe(true);
      expect(result.metadata.frontmatter?.title).toBe('Only Frontmatter');
    });

    it('should handle empty frontmatter', async () => {
      const content = `---
---
Content after empty frontmatter`;

      const result = await renderer.render(content);

      expect(result.content).toBe('Content after empty frontmatter');
      expect(result.metadata.hasFrontmatter).toBe(true);
      expect(result.metadata.frontmatter).toEqual({});
    });

    it('should handle very long content', async () => {
      const longContent = 'x'.repeat(100000);
      const result = await renderer.render(longContent);

      expect(result.content).toBe(longContent);
      expect(result.content.length).toBe(100000);
    });

    it('should handle content with null bytes', async () => {
      const content = 'Before\x00After';
      const result = await renderer.render(content);

      expect(result.content).toBe(content);
    });

    it('should handle unclosed frontmatter as regular content', async () => {
      const content = `---
title: Unclosed
No closing delimiter here`;

      const result = await renderer.render(content);

      expect(result.content).toBe(content);
      expect(result.metadata.hasFrontmatter).toBe(false);
    });

    it('should handle frontmatter with keys containing hyphens', async () => {
      const content = `---
my-key: value
another-long-key: another value
---
Content`;

      const result = await renderer.render(content);

      expect(result.metadata.frontmatter?.['my-key']).toBe('value');
      expect(result.metadata.frontmatter?.['another-long-key']).toBe('another value');
    });

    it('should handle frontmatter with underscore keys', async () => {
      const content = `---
_private: secret
__dunder__: magic
---
Content`;

      const result = await renderer.render(content);

      expect(result.metadata.frontmatter?.['_private']).toBe('secret');
      expect(result.metadata.frontmatter?.['__dunder__']).toBe('magic');
    });
  });

  describe('Obsidian Compatibility', () => {
    it('should handle typical Obsidian note frontmatter', async () => {
      const content = `---
aliases:
  - My Alias
  - Another Alias
tags:
  - note
  - documentation
created: 2024-01-15
modified: 2024-01-20
---
# My Note

This is the content of my Obsidian note.

It contains [[wikilinks]] and other formatting.`;

      const result = await renderer.render(content);

      expect(result.metadata.frontmatter?.aliases).toEqual(['My Alias', 'Another Alias']);
      expect(result.metadata.frontmatter?.tags).toEqual(['note', 'documentation']);
      expect(result.content).toContain('# My Note');
      expect(result.content).toContain('[[wikilinks]]');
    });

    it('should preserve Obsidian wikilinks in content', async () => {
      const content = `Check out [[Other Note]] and [[Folder/Nested Note|Display Text]].

Also see ![[Embedded Note]] and ![[image.png]]`;

      const result = await renderer.render(content);

      expect(result.content).toContain('[[Other Note]]');
      expect(result.content).toContain('[[Folder/Nested Note|Display Text]]');
      expect(result.content).toContain('![[Embedded Note]]');
      expect(result.content).toContain('![[image.png]]');
    });

    it('should preserve Obsidian callouts', async () => {
      const content = `> [!NOTE]
> This is a note callout

> [!WARNING] Custom Title
> This is a warning with custom title`;

      const result = await renderer.render(content);

      expect(result.content).toContain('[!NOTE]');
      expect(result.content).toContain('[!WARNING] Custom Title');
    });
  });

  describe('Performance', () => {
    it('should handle multiple consecutive renders efficiently', async () => {
      const content = `---
title: Performance Test
---
Some content here`;

      const iterations = 1000;
      const startTime = performance.now();

      for (let i = 0; i < iterations; i++) {
        await renderer.render(content);
      }

      const endTime = performance.now();
      const totalTime = endTime - startTime;
      const avgTime = totalTime / iterations;

      // Average render should be under 1ms for simple content
      expect(avgTime).toBeLessThan(1);
    });

    it('should handle renderSync efficiently', () => {
      const content = 'Simple content';
      const iterations = 10000;

      const startTime = performance.now();

      for (let i = 0; i < iterations; i++) {
        renderer.renderSync(content);
      }

      const endTime = performance.now();
      const totalTime = endTime - startTime;
      const avgTime = totalTime / iterations;

      // Sync render should be very fast
      expect(avgTime).toBeLessThan(0.1);
    });
  });
});

