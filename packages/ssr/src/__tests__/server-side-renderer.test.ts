import { describe, it, expect, beforeEach } from 'vitest';
import { ServerSideRenderer } from '../renderers/server-side-renderer';
import type { ResolvedLink, ResolvedEmbed } from '../types';

describe('ServerSideRenderer', () => {
  let renderer: ServerSideRenderer;

  beforeEach(() => {
    renderer = new ServerSideRenderer();
  });

  describe('Basic Markdown Rendering', () => {
    it('should render headings', async () => {
      const content = '# Heading 1\n## Heading 2\n### Heading 3';
      const result = await renderer.render(content);

      expect(result.content).toContain('<h1>Heading 1</h1>');
      expect(result.content).toContain('<h2>Heading 2</h2>');
      expect(result.content).toContain('<h3>Heading 3</h3>');
    });

    it('should render paragraphs', async () => {
      const content = 'This is a paragraph.\n\nThis is another paragraph.';
      const result = await renderer.render(content);

      expect(result.content).toContain('<p>This is a paragraph.</p>');
      expect(result.content).toContain('<p>This is another paragraph.</p>');
    });

    it('should render bold and italic text', async () => {
      const content = '**bold** and *italic* and ***both***';
      const result = await renderer.render(content);

      expect(result.content).toContain('<strong>bold</strong>');
      expect(result.content).toContain('<em>italic</em>');
    });

    it('should render code blocks', async () => {
      const content = '```javascript\nconst x = 42;\n```';
      const result = await renderer.render(content);

      expect(result.content).toContain('<code');
      expect(result.content).toContain('const x = 42;');
    });

    it('should render inline code', async () => {
      const content = 'Use the `console.log()` function.';
      const result = await renderer.render(content);

      expect(result.content).toContain('<code>console.log()</code>');
    });

    it('should render lists', async () => {
      const content = '- Item 1\n- Item 2\n- Item 3';
      const result = await renderer.render(content);

      expect(result.content).toContain('<ul>');
      expect(result.content).toContain('<li>Item 1</li>');
      expect(result.content).toContain('<li>Item 2</li>');
    });

    it('should render ordered lists', async () => {
      const content = '1. First\n2. Second\n3. Third';
      const result = await renderer.render(content);

      expect(result.content).toContain('<ol>');
      expect(result.content).toContain('<li>First</li>');
    });

    it('should render blockquotes', async () => {
      const content = '> This is a quote';
      const result = await renderer.render(content);

      expect(result.content).toContain('<blockquote>');
      expect(result.content).toContain('This is a quote');
    });

    it('should render standard markdown links', async () => {
      const content = '[Click here](https://example.com)';
      const result = await renderer.render(content);

      expect(result.content).toContain('<a href="https://example.com"');
      expect(result.content).toContain('Click here</a>');
    });

    it('should render images', async () => {
      const content = '![Alt text](image.png)';
      const result = await renderer.render(content);

      expect(result.content).toContain('<img');
      expect(result.content).toContain('alt="Alt text"');
    });
  });

  describe('GitHub Flavored Markdown', () => {
    it('should render tables', async () => {
      const content = `
| Header 1 | Header 2 |
| -------- | -------- |
| Cell 1   | Cell 2   |
      `;
      const result = await renderer.render(content);

      expect(result.content).toContain('<table>');
      expect(result.content).toContain('<th>');
      expect(result.content).toContain('<td>');
    });

    it('should render strikethrough', async () => {
      const content = '~~deleted text~~';
      const result = await renderer.render(content);

      expect(result.content).toContain('<del>deleted text</del>');
    });

    it('should render task lists', async () => {
      const content = '- [ ] Unchecked\n- [x] Checked';
      const result = await renderer.render(content);

      expect(result.content).toContain('type="checkbox"');
    });

    it('should autolink URLs', async () => {
      const content = 'Visit https://example.com for more info.';
      const result = await renderer.render(content);

      expect(result.content).toContain('href="https://example.com"');
    });
  });

  describe('WikiLinks', () => {
    it('should transform simple WikiLinks', async () => {
      const content = 'Check out [[My Note]] for more info.';
      const result = await renderer.render(content);

      expect(result.content).toContain('class="obsidian-internal-link');
      expect(result.content).toContain('>My Note</a>');
      expect(result.content).toContain('href="My%20Note.md"');
    });

    it('should transform WikiLinks with aliases', async () => {
      const content = 'See [[Folder/Note|Display Text]] here.';
      const result = await renderer.render(content);

      expect(result.content).toContain('>Display Text</a>');
      expect(result.content).toContain('href="Folder/Note.md"');
    });

    it('should transform WikiLinks with heading references', async () => {
      const content = 'Jump to [[Note#Section]]';
      const result = await renderer.render(content);

      expect(result.content).toContain('href="Note.md#section"');
      expect(result.content).toContain('>Note > Section</a>');
    });

    it('should use linkResolver when provided', async () => {
      const linkResolver = (link: string): ResolvedLink => ({
        href: `/notes/${link.toLowerCase().replace(/\s+/g, '-')}`,
        exists: true,
      });

      const customRenderer = new ServerSideRenderer({ linkResolver });
      const content = '[[My Note]]';
      const result = await customRenderer.render(content);

      expect(result.content).toContain('href="/notes/my-note"');
      expect(result.content).not.toContain('is-unresolved');
    });

    it('should mark unresolved links', async () => {
      const linkResolver = (link: string): ResolvedLink => ({
        href: `/notes/${link}`,
        exists: false,
      });

      const customRenderer = new ServerSideRenderer({ linkResolver });
      const content = '[[Nonexistent Note]]';
      const result = await customRenderer.render(content);

      expect(result.content).toContain('is-unresolved');
    });
  });

  describe('Embeds', () => {
    // Use unsanitized renderer for embed tests to see raw HTML output
    let unsanitizedRenderer: ServerSideRenderer;

    beforeEach(() => {
      unsanitizedRenderer = new ServerSideRenderer({ sanitize: false });
    });

    it('should transform image embeds', async () => {
      const content = '![[image.png]]';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('class="obsidian-embed');
      expect(result.content).toContain('obsidian-embed-image');
      expect(result.content).toContain('<img');
      expect(result.content).toContain('src="image.png"');
    });

    it('should transform image embeds with size', async () => {
      const content = '![[image.png|300]]';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('width="300"');
    });

    it('should transform image embeds with width and height', async () => {
      const content = '![[image.png|300x200]]';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('width="300"');
      expect(result.content).toContain('height="200"');
    });

    it('should transform audio embeds', async () => {
      const content = '![[audio.mp3]]';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('obsidian-embed-audio');
      expect(result.content).toContain('<audio');
      expect(result.content).toContain('controls');
    });

    it('should transform video embeds', async () => {
      const content = '![[video.mp4]]';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('obsidian-embed-video');
      expect(result.content).toContain('<video');
      expect(result.content).toContain('controls');
    });

    it('should transform PDF embeds', async () => {
      const content = '![[document.pdf]]';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('obsidian-embed-pdf');
      expect(result.content).toContain('<iframe');
    });

    it('should transform note embeds', async () => {
      const content = '![[Embedded Note]]';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('obsidian-embed-note');
      expect(result.content).toContain('data-embed="Embedded Note"');
    });

    it('should use embedResolver when provided', async () => {
      const embedResolver = (embed: string): ResolvedEmbed => ({
        type: 'image',
        src: `/assets/${embed}`,
        exists: true,
        alt: 'Resolved image',
      });

      const customRenderer = new ServerSideRenderer({ embedResolver, sanitize: false });
      const content = '![[photo.jpg]]';
      const result = await customRenderer.render(content);

      expect(result.content).toContain('src="/assets/photo.jpg"');
    });
  });

  describe('Callouts', () => {
    // Use unsanitized renderer for callout tests
    let unsanitizedRenderer: ServerSideRenderer;

    beforeEach(() => {
      unsanitizedRenderer = new ServerSideRenderer({ sanitize: false });
    });

    it('should transform NOTE callout', async () => {
      const content = '> [!NOTE]\n> This is a note.';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('class="obsidian-callout');
      expect(result.content).toContain('obsidian-callout-note');
      expect(result.content).toContain('data-callout="note"');
    });

    it('should transform WARNING callout', async () => {
      const content = '> [!WARNING]\n> Be careful!';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('obsidian-callout-warning');
    });

    it('should handle callout with custom title', async () => {
      const content = '> [!TIP] Pro Tip\n> Do this instead.';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('Pro Tip');
    });

    it('should handle foldable callout with +', async () => {
      const content = '> [!INFO]+ Expandable\n> Hidden content.';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('<details');
      expect(result.content).toContain('open');
    });

    it('should handle foldable callout with -', async () => {
      const content = '> [!INFO]- Collapsed\n> Hidden content.';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('<details');
      // Check it's collapsed (no 'open' attribute after class definition)
    });

    it('should handle callout aliases', async () => {
      const content = '> [!HINT]\n> Same as TIP.';
      const result = await unsanitizedRenderer.render(content);

      // HINT is an alias for TIP
      expect(result.content).toContain('obsidian-callout-tip');
    });

    it('should handle callout with metadata (pipe syntax)', async () => {
      const content = '> [!QUOTE|badge]\n> This is a quote with metadata.';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('obsidian-callout-quote');
      expect(result.content).toContain('data-callout-metadata="badge"');
    });

    it('should handle callout with metadata and title', async () => {
      const content = '> [!WARNING|urgent] Important Warning\n> Please read carefully.';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('obsidian-callout-warning');
      expect(result.content).toContain('data-callout-metadata="urgent"');
      expect(result.content).toContain('Important Warning');
    });

    it('should handle foldable callout with metadata', async () => {
      const content = '> [!NOTE|custom]+ Custom Note\n> Expandable content.';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('<details');
      expect(result.content).toContain('data-callout-metadata="custom"');
      expect(result.content).toContain('open');
    });
  });

  describe('Highlights', () => {
    // Use unsanitized renderer for highlight tests
    let unsanitizedRenderer: ServerSideRenderer;

    beforeEach(() => {
      unsanitizedRenderer = new ServerSideRenderer({ sanitize: false });
    });

    it('should transform highlight syntax', async () => {
      const content = 'This is ==highlighted text== in a sentence.';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content).toContain('<mark');
      expect(result.content).toContain('obsidian-highlight');
      expect(result.content).toContain('>highlighted text</mark>');
    });

    it('should handle multiple highlights', async () => {
      const content = '==First== and ==second== highlight.';
      const result = await unsanitizedRenderer.render(content);

      expect(result.content.match(/<mark/g)?.length).toBe(2);
    });
  });

  describe('Frontmatter', () => {
    it('should extract frontmatter by default', async () => {
      const content = `---
title: My Note
tags: [a, b, c]
---
# Content`;
      const result = await renderer.render(content);

      expect(result.metadata.hasFrontmatter).toBe(true);
      expect(result.metadata.frontmatter?.title).toBe('My Note');
      expect(result.metadata.frontmatter?.tags).toEqual(['a', 'b', 'c']);
      expect(result.content).not.toContain('---');
    });

    it('should preserve frontmatter when extractFrontmatter is false', async () => {
      const content = `---
title: Test
---
Content`;
      const result = await renderer.render(content, { extractFrontmatter: false });

      expect(result.metadata.hasFrontmatter).toBe(false);
    });

    it('should handle content without frontmatter', async () => {
      const content = '# Just Content';
      const result = await renderer.render(content);

      expect(result.metadata.hasFrontmatter).toBe(false);
      expect(result.metadata.frontmatter).toBeUndefined();
    });
  });

  describe('Options', () => {
    it('should use custom class prefix', async () => {
      const customRenderer = new ServerSideRenderer({ classPrefix: 'custom' });
      const content = '[[Link]]';
      const result = await customRenderer.render(content);

      expect(result.content).toContain('custom-internal-link');
    });

    it('should disable GFM when specified', async () => {
      const customRenderer = new ServerSideRenderer({ gfm: false });
      const content = '~~strikethrough~~';
      const result = await customRenderer.render(content);

      // Without GFM, strikethrough won't be converted
      expect(result.content).toContain('~~strikethrough~~');
    });

    it('should include render time in metadata', async () => {
      const content = '# Test';
      const result = await renderer.render(content);

      expect(result.metadata.renderTime).toBeDefined();
      expect(typeof result.metadata.renderTime).toBe('number');
    });
  });

  describe('Real-world Obsidian Content', () => {
    it('should render complex Obsidian note', async () => {
      const unsanitizedRenderer = new ServerSideRenderer({ sanitize: false });
      const content = `---
title: Project Notes
tags: [project, work]
---
# Project Overview

This is a project about [[Machine Learning]] and ==AI==.

## Key Features

- Feature 1 with [[Link A]]
- Feature 2 with ![[diagram.png|400]]
- [ ] TODO: Implement feature 3

> [!NOTE]
> Remember to check [[Documentation]]

For more details, see [[Project/Details#Implementation]].
      `;

      const result = await unsanitizedRenderer.render(content);

      // Check frontmatter
      expect(result.metadata.hasFrontmatter).toBe(true);
      expect(result.metadata.frontmatter?.title).toBe('Project Notes');

      // Check headings
      expect(result.content).toContain('<h1>Project Overview</h1>');
      expect(result.content).toContain('<h2>Key Features</h2>');

      // Check WikiLinks are transformed
      expect(result.content).toContain('obsidian-internal-link');

      // Check highlights
      expect(result.content).toContain('<mark');
      expect(result.content).toContain('>AI</mark>');

      // Check embeds
      expect(result.content).toContain('obsidian-embed-image');
      expect(result.content).toContain('width="400"');

      // Check task list
      expect(result.content).toContain('type="checkbox"');

      // Check callout
      expect(result.content).toContain('obsidian-callout-note');
    });

    it('should preserve content inside code blocks', async () => {
      const content = `
\`\`\`javascript
// [[Not a link]]
const text = "![[Not an embed]]";
const tag = "#notAtag";
\`\`\`
      `;

      const result = await renderer.render(content);

      // Code should be preserved, not transformed
      expect(result.content).not.toContain('obsidian-internal-link');
      expect(result.content).not.toContain('obsidian-embed');
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty content', async () => {
      const result = await renderer.render('');

      expect(result.content).toBe('');
    });

    it('should handle content with only whitespace', async () => {
      const result = await renderer.render('   \n\n   ');

      expect(result.content.trim()).toBe('');
    });

    it('should handle nested WikiLinks (edge case)', async () => {
      const content = '[[Outer [[Inner]] Link]]';
      // This is invalid syntax but shouldn't crash
      const result = await renderer.render(content);

      expect(result.content).toBeDefined();
    });

    it('should handle unclosed WikiLinks', async () => {
      const content = '[[Unclosed link';
      const result = await renderer.render(content);

      // Should preserve the text
      expect(result.content).toContain('[[Unclosed link');
    });

    it('should handle very long content', async () => {
      const content = '# Heading\n\n' + 'Lorem ipsum. '.repeat(10000);
      const result = await renderer.render(content);

      expect(result.content).toContain('<h1>Heading</h1>');
    });
  });
});

