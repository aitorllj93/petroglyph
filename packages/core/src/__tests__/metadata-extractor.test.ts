import { describe, it, expect } from 'bun:test';
import {
  extractWikiLinks,
  extractMarkdownLinks,
  extractUrls,
  extractLinks,
  extractEmbeds,
  extractTags,
  extractHeadings,
  extractFootnotes,
  extractFootnoteRefs,
  extractReferenceLinks,
  extractListItems,
  extractBlocks,
  extractSections,
  extractFrontmatterLinks,
  extractMetadata,
  createEmptyMetadata,
} from '../utils/metadata-extractor';

describe('Metadata Extractor', () => {
  describe('extractWikiLinks', () => {
    it('should extract simple WikiLinks', () => {
      const content = 'Check out [[My Note]] for more info.';
      const links = extractWikiLinks(content);

      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({
        original: '[[My Note]]',
        target: 'My Note',
        type: 'wikilink',
        hasHeading: false,
        hasBlock: false,
      });
    });

    it('should extract WikiLinks with aliases', () => {
      const content = 'See [[Folder/Note|Display Text]] here.';
      const links = extractWikiLinks(content);

      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({
        original: '[[Folder/Note|Display Text]]',
        target: 'Folder/Note',
        displayText: 'Display Text',
        type: 'wikilink',
      });
    });

    it('should extract WikiLinks with heading references', () => {
      const content = 'Jump to [[Note#Section]] for details.';
      const links = extractWikiLinks(content);

      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({
        target: 'Note',
        hasHeading: true,
        heading: 'Section',
      });
    });

    it('should extract WikiLinks with block references', () => {
      const content = 'Reference [[Note^block123]] directly.';
      const links = extractWikiLinks(content);

      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({
        target: 'Note',
        hasBlock: true,
        blockId: 'block123',
      });
    });

    it('should extract WikiLinks with both heading and block', () => {
      const content = 'See [[Note#Section^block-id]]';
      const links = extractWikiLinks(content);

      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({
        target: 'Note',
        hasHeading: true,
        heading: 'Section',
        hasBlock: true,
        blockId: 'block-id',
      });
    });

    it('should extract multiple WikiLinks', () => {
      const content = `
        First [[Note A]] and then [[Note B]].
        Also see [[Folder/Note C|Alias]].
      `;
      const links = extractWikiLinks(content);

      expect(links).toHaveLength(3);
      expect(links.map(l => l.target)).toEqual(['Note A', 'Note B', 'Folder/Note C']);
    });

    it('should not extract WikiLinks inside code blocks', () => {
      const content = `
Regular text [[Link1]]

\`\`\`javascript
const link = "[[Not A Link]]";
\`\`\`

After code [[Link2]]
      `;
      const links = extractWikiLinks(content);

      expect(links).toHaveLength(2);
      expect(links.map(l => l.target)).toEqual(['Link1', 'Link2']);
    });

    it('should not extract WikiLinks inside inline code', () => {
      const content = 'Use `[[inline code]]` and [[actual link]].';
      const links = extractWikiLinks(content);

      expect(links).toHaveLength(1);
      expect(links[0]!.target).toBe('actual link');
    });

    it('should include position information', () => {
      const content = '[[Note]]';
      const links = extractWikiLinks(content);

      expect(links[0]!.position).toMatchObject({
        line: 1,
        column: 1,
        offset: 0,
      });
    });
  });

  describe('extractMarkdownLinks', () => {
    it('should extract Markdown links', () => {
      const content = 'Click [here](./path/to/file.md) to continue.';
      const links = extractMarkdownLinks(content);

      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({
        target: './path/to/file.md',
        displayText: 'here',
        type: 'markdown',
      });
    });

    it('should extract URL links', () => {
      const content = 'Visit [Google](https://google.com) now.';
      const links = extractMarkdownLinks(content);

      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({
        target: 'https://google.com',
        displayText: 'Google',
        type: 'url',
      });
    });

    it('should extract links with titles', () => {
      const content = '[Link](https://example.com "Example Title")';
      const links = extractMarkdownLinks(content);

      expect(links).toHaveLength(1);
      expect(links[0]!.target).toBe('https://example.com');
    });

    it('should handle heading fragments', () => {
      const content = '[Section](./file.md#heading)';
      const links = extractMarkdownLinks(content);

      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({
        target: './file.md',
        hasHeading: true,
        heading: 'heading',
      });
    });
  });

  describe('extractUrls', () => {
    it('should extract standalone HTTP URLs', () => {
      const content = 'Check https://example.com for more info.';
      const links = extractUrls(content);

      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({
        target: 'https://example.com',
        type: 'url',
      });
    });

    it('should extract multiple URLs', () => {
      const content = 'Visit http://foo.com and https://bar.com';
      const links = extractUrls(content);

      expect(links).toHaveLength(2);
    });

    it('should not match URLs inside markdown link syntax', () => {
      const content = '[text](https://example.com)';
      const links = extractUrls(content);

      // Should not match because it's inside ()
      expect(links).toHaveLength(0);
    });
  });

  describe('extractLinks', () => {
    it('should extract all types of links', () => {
      const content = `
[[WikiLink]]
[Markdown](./file.md)
https://standalone.url
      `;
      const links = extractLinks(content);

      expect(links).toHaveLength(3);
      expect(links.map(l => l.type)).toContain('wikilink');
      expect(links.map(l => l.type)).toContain('markdown');
      expect(links.map(l => l.type)).toContain('url');
    });

    it('should sort links by position', () => {
      const content = '[[First]] then [second](./s.md) and [[Third]]';
      const links = extractLinks(content);

      expect(links).toHaveLength(3);
      expect(links[0]!.target).toBe('First');
      expect(links[1]!.target).toBe('./s.md');
      expect(links[2]!.target).toBe('Third');
    });
  });

  describe('extractEmbeds', () => {
    it('should extract image embeds', () => {
      const content = '![[image.png]]';
      const embeds = extractEmbeds(content);

      expect(embeds).toHaveLength(1);
      expect(embeds[0]).toMatchObject({
        original: '![[image.png]]',
        target: 'image.png',
        type: 'image',
      });
    });

    it('should extract note embeds', () => {
      const content = '![[Embedded Note]]';
      const embeds = extractEmbeds(content);

      expect(embeds).toHaveLength(1);
      expect(embeds[0]).toMatchObject({
        target: 'Embedded Note',
        type: 'note',
      });
    });

    it('should extract embeds with aliases', () => {
      const content = '![[document.pdf|My PDF]]';
      const embeds = extractEmbeds(content);

      expect(embeds).toHaveLength(1);
      expect(embeds[0]).toMatchObject({
        target: 'document.pdf',
        displayText: 'My PDF',
        type: 'pdf',
      });
    });

    it('should extract embeds with heading references', () => {
      const content = '![[Note#Section]]';
      const embeds = extractEmbeds(content);

      expect(embeds).toHaveLength(1);
      expect(embeds[0]).toMatchObject({
        target: 'Note',
        hasHeading: true,
        heading: 'Section',
        type: 'note',
      });
    });

    it('should extract embeds with block references', () => {
      const content = '![[Note^block123]]';
      const embeds = extractEmbeds(content);

      expect(embeds).toHaveLength(1);
      expect(embeds[0]).toMatchObject({
        target: 'Note',
        hasBlock: true,
        blockId: 'block123',
      });
    });

    it('should detect audio embeds', () => {
      const content = '![[audio.mp3]]';
      const embeds = extractEmbeds(content);

      expect(embeds[0]!.type).toBe('audio');
    });

    it('should detect video embeds', () => {
      const content = '![[video.mp4]]';
      const embeds = extractEmbeds(content);

      expect(embeds[0]!.type).toBe('video');
    });

    it('should detect various image formats', () => {
      const formats = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'];

      for (const fmt of formats) {
        const content = `![[image.${fmt}]]`;
        const embeds = extractEmbeds(content);
        expect(embeds[0]!.type).toBe('image');
      }
    });
  });

  describe('extractTags', () => {
    it('should extract simple tags', () => {
      const content = 'This is #important content.';
      const tags = extractTags(content);

      expect(tags).toHaveLength(1);
      expect(tags[0]).toMatchObject({
        original: '#important',
        tag: 'important',
      });
    });

    it('should extract nested tags', () => {
      const content = 'Tagged with #project/work/urgent';
      const tags = extractTags(content);

      expect(tags).toHaveLength(1);
      expect(tags[0]!.tag).toBe('project/work/urgent');
    });

    it('should extract multiple tags', () => {
      const content = '#tag1 some text #tag2 more #tag3';
      const tags = extractTags(content);

      expect(tags).toHaveLength(3);
      expect(tags.map(t => t.tag)).toEqual(['tag1', 'tag2', 'tag3']);
    });

    it('should not extract tags inside code', () => {
      const content = '`#notAtag` but #realTag is';
      const tags = extractTags(content);

      expect(tags).toHaveLength(1);
      expect(tags[0]!.tag).toBe('realTag');
    });

    it('should not match hash in URLs', () => {
      const content = 'https://example.com#section is not a tag';
      const tags = extractTags(content);

      // The tag regex should not match fragments in URLs
      expect(tags.filter(t => t.tag === 'section')).toHaveLength(0);
    });

    it('should handle tags with numbers', () => {
      const content = '#tag123 and #project2024';
      const tags = extractTags(content);

      expect(tags).toHaveLength(2);
      expect(tags.map(t => t.tag)).toEqual(['tag123', 'project2024']);
    });

    it('should handle tags with underscores and hyphens', () => {
      const content = '#my_tag and #another-tag';
      const tags = extractTags(content);

      expect(tags).toHaveLength(2);
    });
  });

  describe('extractHeadings', () => {
    it('should extract headings of all levels', () => {
      const content = `
# Heading 1
## Heading 2
### Heading 3
#### Heading 4
##### Heading 5
###### Heading 6
      `;
      const headings = extractHeadings(content);

      expect(headings).toHaveLength(6);
      expect(headings.map(h => h.level)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('should extract heading text correctly', () => {
      const content = '# My Important Heading';
      const headings = extractHeadings(content);

      expect(headings).toHaveLength(1);
      expect(headings[0]!.text).toBe('My Important Heading');
    });

    it('should handle headings with special characters', () => {
      const content = '## Heading with *bold* and `code`';
      const headings = extractHeadings(content);

      expect(headings[0]!.text).toBe('Heading with *bold* and `code`');
    });

    it('should not extract headings inside code blocks', () => {
      const content = `
# Real Heading

\`\`\`markdown
# Not a heading
\`\`\`

## Another Real Heading
      `;
      const headings = extractHeadings(content);

      expect(headings).toHaveLength(2);
      expect(headings.map(h => h.text)).toEqual(['Real Heading', 'Another Real Heading']);
    });

    it('should include position information', () => {
      const content = `Line 1
# Heading`;
      const headings = extractHeadings(content);

      expect(headings[0]!.position.line).toBe(2);
    });
  });

  describe('extractFootnotes', () => {
    it('should extract footnote definitions', () => {
      const content = `
Some text[^1] with footnotes.

[^1]: This is the footnote content.
      `;
      const footnotes = extractFootnotes(content);

      expect(footnotes).toHaveLength(1);
      expect(footnotes[0]).toMatchObject({
        id: '1',
        content: 'This is the footnote content.',
      });
    });

    it('should extract multiple footnotes', () => {
      const content = `
[^first]: First footnote
[^second]: Second footnote
[^third]: Third footnote
      `;
      const footnotes = extractFootnotes(content);

      expect(footnotes).toHaveLength(3);
      expect(footnotes.map(f => f.id)).toEqual(['first', 'second', 'third']);
    });

    it('should handle named footnotes', () => {
      const content = '[^my-note]: Footnote with named ID';
      const footnotes = extractFootnotes(content);

      expect(footnotes[0]!.id).toBe('my-note');
    });
  });

  describe('extractFootnoteRefs', () => {
    it('should extract footnote references', () => {
      const content = 'Text with a footnote[^1] reference.';
      const refs = extractFootnoteRefs(content);

      expect(refs).toHaveLength(1);
      expect(refs[0]!.id).toBe('1');
    });

    it('should not match footnote definitions', () => {
      const content = `
Reference[^1] here.
[^1]: Definition here.
      `;
      const refs = extractFootnoteRefs(content);

      expect(refs).toHaveLength(1);
      expect(refs[0]!.id).toBe('1');
    });

    it('should extract multiple references to same footnote', () => {
      const content = 'First[^1] and second[^1] reference.';
      const refs = extractFootnoteRefs(content);

      expect(refs).toHaveLength(2);
    });
  });

  describe('extractReferenceLinks', () => {
    it('should extract reference link definitions', () => {
      const content = `
[example]: https://example.com
[docs]: https://docs.example.com "Documentation"
      `;
      const refLinks = extractReferenceLinks(content);

      expect(refLinks).toHaveLength(2);
      expect(refLinks[0]).toMatchObject({
        id: 'example',
        url: 'https://example.com',
      });
      expect(refLinks[1]).toMatchObject({
        id: 'docs',
        url: 'https://docs.example.com',
        title: 'Documentation',
      });
    });
  });

  describe('extractListItems', () => {
    it('should extract unordered list items', () => {
      const content = `
- Item 1
- Item 2
- Item 3
      `;
      const items = extractListItems(content);

      expect(items).toHaveLength(3);
      expect(items.every(i => !i.ordered)).toBe(true);
    });

    it('should extract ordered list items', () => {
      const content = `
1. First
2. Second
3. Third
      `;
      const items = extractListItems(content);

      expect(items).toHaveLength(3);
      expect(items.every(i => i.ordered)).toBe(true);
      expect(items.map(i => i.order)).toEqual([1, 2, 3]);
    });

    it('should detect nesting levels', () => {
      const content = `
- Level 0
  - Level 1
    - Level 2
      `;
      const items = extractListItems(content);

      expect(items).toHaveLength(3);
      expect(items.map(i => i.level)).toEqual([0, 1, 2]);
    });

    it('should extract task list items', () => {
      const content = `
- [ ] Uncompleted task
- [x] Completed task
- [X] Also completed
      `;
      const items = extractListItems(content);

      expect(items).toHaveLength(3);
      expect(items.every(i => i.isTask)).toBe(true);
      expect(items[0]!.isCompleted).toBe(false);
      expect(items[1]!.isCompleted).toBe(true);
      expect(items[2]!.isCompleted).toBe(true);
    });

    it('should handle asterisk and plus markers', () => {
      const content = `
* Asterisk item
+ Plus item
      `;
      const items = extractListItems(content);

      expect(items).toHaveLength(2);
    });
  });

  describe('extractBlocks', () => {
    it('should extract block IDs', () => {
      const content = `
This is a paragraph with an ID. ^block1

Another paragraph. ^block-two
      `;
      const blocks = extractBlocks(content);

      expect(blocks).toHaveLength(2);
      expect(blocks.map(b => b.id)).toEqual(['block1', 'block-two']);
    });

    it('should capture block content', () => {
      const content = 'Important text here ^myblock';
      const blocks = extractBlocks(content);

      expect(blocks[0]).toMatchObject({
        id: 'myblock',
        content: 'Important text here',
      });
    });
  });

  describe('extractSections', () => {
    it('should create single section for content without headings', () => {
      const content = 'Just some content\nwithout any headings.';
      const sections = extractSections(content);

      expect(sections).toHaveLength(1);
      expect(sections[0]!.heading).toBeNull();
    });

    it('should create sections from headings', () => {
      const content = `
# Section 1
Content 1

# Section 2
Content 2
      `;
      const sections = extractSections(content);

      expect(sections.length).toBeGreaterThanOrEqual(2);
    });

    it('should handle content before first heading', () => {
      const content = `
Intro paragraph.

# First Section
Section content.
      `;
      const sections = extractSections(content);

      expect(sections[0]!.heading).toBeNull();
      expect(sections[0]!.content).toContain('Intro paragraph');
    });

    it('should include line numbers', () => {
      const content = `# Heading
Content`;
      const sections = extractSections(content);

      expect(sections[0]!.startLine).toBe(1);
      expect(sections[0]!.endLine).toBeGreaterThanOrEqual(1);
    });
  });

  describe('extractFrontmatterLinks', () => {
    it('should extract WikiLinks from frontmatter strings', () => {
      const frontmatter = {
        related: '[[Other Note]]',
      };
      const links = extractFrontmatterLinks(frontmatter);

      expect(links).toHaveLength(1);
      expect(links[0]!.target).toBe('Other Note');
    });

    it('should extract WikiLinks from arrays', () => {
      const frontmatter = {
        links: ['[[Note A]]', '[[Note B]]'],
      };
      const links = extractFrontmatterLinks(frontmatter);

      expect(links).toHaveLength(2);
    });

    it('should extract WikiLinks from nested objects', () => {
      const frontmatter = {
        data: {
          reference: '[[Nested Link]]',
        },
      };
      const links = extractFrontmatterLinks(frontmatter);

      expect(links).toHaveLength(1);
      expect(links[0]!.target).toBe('Nested Link');
    });

    it('should extract Markdown links from frontmatter', () => {
      const frontmatter = {
        url: '[Example](https://example.com)',
      };
      const links = extractFrontmatterLinks(frontmatter);

      expect(links).toHaveLength(1);
      expect(links[0]!.type).toBe('url');
    });

    it('should handle frontmatter with no links', () => {
      const frontmatter = {
        title: 'My Note',
        tags: ['a', 'b'],
        count: 42,
      };
      const links = extractFrontmatterLinks(frontmatter);

      expect(links).toHaveLength(0);
    });
  });

  describe('extractMetadata', () => {
    it('should extract complete metadata from content', () => {
      const content = `# Heading

This is [[a link]] and ![[an embed]].

#tag1 #tag2

- List item 1
- [ ] Task item

Paragraph with a footnote[^1].

[^1]: Footnote content

Paragraph ^block-id`;
      const metadata = extractMetadata(content);

      expect(metadata.headings).toHaveLength(1);
      // Check that wikilinks contain our expected link
      const wikilinks = metadata.links.filter(l => l.type === 'wikilink');
      expect(wikilinks.some(l => l.target === 'a link')).toBe(true);
      expect(metadata.embeds).toHaveLength(1);
      expect(metadata.embeds[0]!.target).toBe('an embed');
      expect(metadata.tags).toHaveLength(2);
      expect(metadata.listItems.length).toBeGreaterThan(0);
      expect(metadata.footnotes).toHaveLength(1);
      expect(metadata.footnoteRefs).toHaveLength(1);
      expect(metadata.blocks).toHaveLength(1);
    });

    it('should include frontmatter links when provided', () => {
      const content = '[[Content Link]]';
      const frontmatter = { related: '[[Frontmatter Link]]' };

      const metadata = extractMetadata(content, frontmatter);

      expect(metadata.links).toHaveLength(1);
      expect(metadata.frontmatterLinks).toHaveLength(1);
    });

    it('should handle empty content', () => {
      const metadata = extractMetadata('');

      expect(metadata.links).toHaveLength(0);
      expect(metadata.embeds).toHaveLength(0);
      expect(metadata.tags).toHaveLength(0);
      expect(metadata.headings).toHaveLength(0);
    });
  });

  describe('createEmptyMetadata', () => {
    it('should create metadata with all empty arrays', () => {
      const metadata = createEmptyMetadata();

      expect(metadata.links).toEqual([]);
      expect(metadata.embeds).toEqual([]);
      expect(metadata.tags).toEqual([]);
      expect(metadata.headings).toEqual([]);
      expect(metadata.footnotes).toEqual([]);
      expect(metadata.footnoteRefs).toEqual([]);
      expect(metadata.referenceLinks).toEqual([]);
      expect(metadata.listItems).toEqual([]);
      expect(metadata.blocks).toEqual([]);
      expect(metadata.sections).toEqual([]);
      expect(metadata.frontmatterLinks).toEqual([]);
    });
  });

  describe('Real-world Obsidian content', () => {
    it('should handle typical Obsidian note', () => {
      const content = `
# Meeting Notes

## Attendees
- [[John Smith]]
- [[Jane Doe]]

## Discussion Points

We discussed the #project/alpha timeline. See ![[project-timeline.png]] for reference.

Key decisions:
1. Launch date moved to Q2
2. Budget approved ^decision-budget

For more details, check [[Project Alpha/Overview#Timeline]].

[^1]: Original proposal submitted 2024-01-15

#meeting #important
      `;

      const metadata = extractMetadata(content);

      // Check headings (3 total: Meeting Notes, Attendees, Discussion Points)
      expect(metadata.headings).toHaveLength(3);
      expect(metadata.headings[0]!.text).toBe('Meeting Notes');
      expect(metadata.headings[1]!.text).toBe('Attendees');
      expect(metadata.headings[2]!.text).toBe('Discussion Points');

      // Check wikilinks (John Smith, Jane Doe, Project Alpha/Overview#Timeline)
      const wikilinks = metadata.links.filter(l => l.type === 'wikilink');
      expect(wikilinks.length).toBeGreaterThanOrEqual(3);
      expect(wikilinks.map(l => l.target)).toContain('John Smith');
      expect(wikilinks.map(l => l.target)).toContain('Jane Doe');
      expect(wikilinks.map(l => l.target)).toContain('Project Alpha/Overview');

      // Check embeds
      expect(metadata.embeds).toHaveLength(1);
      expect(metadata.embeds[0]!.type).toBe('image');

      // Check tags
      expect(metadata.tags.length).toBeGreaterThanOrEqual(3);

      // Check list items
      expect(metadata.listItems.length).toBeGreaterThan(0);

      // Check blocks
      expect(metadata.blocks).toHaveLength(1);
      expect(metadata.blocks[0]!.id).toBe('decision-budget');

      // Check footnotes
      expect(metadata.footnotes).toHaveLength(1);
    });

    it('should handle note with code blocks correctly', () => {
      const content = `
# Code Example

Here's some code:

\`\`\`javascript
// [[This is not a link]]
const tag = '#notAtag';
console.log('![[not an embed]]');
\`\`\`

But [[this is a link]] and #realTag works.
      `;

      const metadata = extractMetadata(content);

      expect(metadata.links).toHaveLength(1);
      expect(metadata.links[0]!.target).toBe('this is a link');
      expect(metadata.tags).toHaveLength(1);
      expect(metadata.tags[0]!.tag).toBe('realTag');
      expect(metadata.embeds).toHaveLength(0);
    });
  });
});

