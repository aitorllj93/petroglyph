import type {
  Position,
  Link,
  Embed,
  Tag,
  Heading,
  Footnote,
  FootnoteRef,
  ReferenceLink,
  ListItem,
  Block,
  Section,
  NoteMetadata,
} from '../types';

// ============================================
// Regex Patterns
// ============================================

/**
 * WikiLink pattern: [[target]] or [[target|alias]]
 * Also supports headings: [[target#heading]] and blocks: [[target^block]]
 */
const WIKILINK_REGEX = /\[\[([^\]|#^]+)(?:#([^\]|^]+))?(?:\^([^\]|]+))?(?:\|([^\]]+))?\]\]/g;

/**
 * Embedded WikiLink pattern: ![[target]] or ![[target|alias]]
 */
const EMBED_REGEX = /!\[\[([^\]|#^]+)(?:#([^\]|^]+))?(?:\^([^\]|]+))?(?:\|([^\]]+))?\]\]/g;

/**
 * Markdown link pattern: [text](url) or [text](url "title")
 */
const MARKDOWN_LINK_REGEX = /\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]+)")?\)/g;

/**
 * URL pattern for detecting standalone URLs
 */
const URL_REGEX = /(?<![[(])(https?:\/\/[^\s<>\[\]]+)/g;

/**
 * Tag pattern: #tag or #nested/tag (not inside code blocks or URLs)
 */
const TAG_REGEX = /(?<![`\w/])#([a-zA-Z][a-zA-Z0-9_/-]*)/g;

/**
 * Heading pattern: # Heading, ## Heading, etc.
 */
const HEADING_REGEX = /^(#{1,6})\s+(.+)$/gm;

/**
 * Footnote definition pattern: [^id]: content
 */
const FOOTNOTE_DEF_REGEX = /^\[\^([^\]]+)\]:\s*(.+)$/gm;

/**
 * Footnote reference pattern: [^id]
 */
const FOOTNOTE_REF_REGEX = /\[\^([^\]]+)\](?!:)/g;

/**
 * Reference link definition pattern: [id]: url "title"
 */
const REFERENCE_LINK_DEF_REGEX = /^\[([^\]^]+)\]:\s*(\S+)(?:\s+"([^"]+)")?$/gm;

/**
 * List item pattern: - item, * item, + item, or 1. item
 */
const LIST_ITEM_REGEX = /^(\s*)([-*+]|\d+\.)\s+(.+)$/gm;

/**
 * Task list pattern: - [ ] or - [x]
 */
const TASK_REGEX = /^(\s*)([-*+])\s+\[([ xX])\]\s+(.+)$/gm;

/**
 * Block ID pattern: ^block-id at the end of a line
 */
const BLOCK_ID_REGEX = /^(.+?)\s+\^([a-zA-Z0-9-]+)\s*$/gm;

// ============================================
// Helper Functions
// ============================================

/**
 * Get the line number and column for a given offset
 */
function getPosition(content: string, offset: number): Position {
  const lines = content.slice(0, offset).split('\n');
  return {
    line: lines.length,
    column: (lines[lines.length - 1]?.length ?? 0) + 1,
    offset,
  };
}

/**
 * Determine embed type based on file extension
 */
function getEmbedType(target: string): Embed['type'] {
  const ext = target.split('.').pop()?.toLowerCase();

  const imageExtensions = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'];
  const audioExtensions = ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'webm', 'aac'];
  const videoExtensions = ['mp4', 'webm', 'ogv', 'mov', 'mkv', 'avi'];
  const pdfExtensions = ['pdf'];

  if (ext && imageExtensions.includes(ext)) return 'image';
  if (ext && audioExtensions.includes(ext)) return 'audio';
  if (ext && videoExtensions.includes(ext)) return 'video';
  if (ext && pdfExtensions.includes(ext)) return 'pdf';

  return 'note';
}

/**
 * Check if text is inside a code block or inline code
 * This is a simplified check - it looks for unbalanced backticks before the position
 */
function isInsideCode(content: string, offset: number): boolean {
  const before = content.slice(0, offset);

  // Check for code blocks (```)
  const codeBlockMatches = before.match(/```/g);
  if (codeBlockMatches && codeBlockMatches.length % 2 !== 0) {
    return true;
  }

  // Check for inline code (single backticks) on the same line
  const lastNewline = before.lastIndexOf('\n');
  const currentLine = before.slice(lastNewline + 1);
  const backtickMatches = currentLine.match(/`/g);
  if (backtickMatches && backtickMatches.length % 2 !== 0) {
    return true;
  }

  return false;
}

// ============================================
// Extraction Functions
// ============================================

/**
 * Extract all WikiLinks from content
 */
export function extractWikiLinks(content: string): Link[] {
  const links: Link[] = [];
  let match: RegExpExecArray | null;

  // Reset regex state
  WIKILINK_REGEX.lastIndex = 0;

  while ((match = WIKILINK_REGEX.exec(content)) !== null) {
    // Skip if inside code
    if (isInsideCode(content, match.index)) continue;

    const [original, target, heading, blockId, displayText] = match;

    links.push({
      original: original!,
      target: target!.trim(),
      displayText: displayText?.trim(),
      type: 'wikilink',
      hasHeading: !!heading,
      heading: heading?.trim(),
      hasBlock: !!blockId,
      blockId: blockId?.trim(),
      position: getPosition(content, match.index),
    });
  }

  return links;
}

/**
 * Extract all Markdown links from content
 */
export function extractMarkdownLinks(content: string): Link[] {
  const links: Link[] = [];
  let match: RegExpExecArray | null;

  MARKDOWN_LINK_REGEX.lastIndex = 0;

  while ((match = MARKDOWN_LINK_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;

    const [original, displayText, url] = match;

    // Parse heading and block from URL if present
    let target = url!;
    let heading: string | undefined;
    let blockId: string | undefined;

    const hashIndex = target.indexOf('#');
    if (hashIndex !== -1) {
      const fragment = target.slice(hashIndex + 1);
      target = target.slice(0, hashIndex);

      const caretIndex = fragment.indexOf('^');
      if (caretIndex !== -1) {
        heading = fragment.slice(0, caretIndex) || undefined;
        blockId = fragment.slice(caretIndex + 1);
      } else {
        heading = fragment;
      }
    }

    const isUrl = url!.startsWith('http://') || url!.startsWith('https://');

    links.push({
      original: original!,
      target,
      displayText: displayText!.trim(),
      type: isUrl ? 'url' : 'markdown',
      hasHeading: !!heading,
      heading,
      hasBlock: !!blockId,
      blockId,
      position: getPosition(content, match.index),
    });
  }

  return links;
}

/**
 * Extract standalone URLs from content
 */
export function extractUrls(content: string): Link[] {
  const links: Link[] = [];
  let match: RegExpExecArray | null;

  URL_REGEX.lastIndex = 0;

  while ((match = URL_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;

    const [url] = match;

    links.push({
      original: url!,
      target: url!,
      type: 'url',
      hasHeading: false,
      hasBlock: false,
      position: getPosition(content, match.index),
    });
  }

  return links;
}

/**
 * Extract all links (wikilinks, markdown links, and URLs)
 */
export function extractLinks(content: string): Link[] {
  return [
    ...extractWikiLinks(content),
    ...extractMarkdownLinks(content),
    ...extractUrls(content),
  ].sort((a, b) => a.position.offset - b.position.offset);
}

/**
 * Extract all embeds from content
 */
export function extractEmbeds(content: string): Embed[] {
  const embeds: Embed[] = [];
  let match: RegExpExecArray | null;

  EMBED_REGEX.lastIndex = 0;

  while ((match = EMBED_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;

    const [original, target, heading, blockId, displayText] = match;

    embeds.push({
      original: original!,
      target: target!.trim(),
      displayText: displayText?.trim(),
      type: getEmbedType(target!),
      hasHeading: !!heading,
      heading: heading?.trim(),
      hasBlock: !!blockId,
      blockId: blockId?.trim(),
      position: getPosition(content, match.index),
    });
  }

  return embeds;
}

/**
 * Extract all tags from content
 */
export function extractTags(content: string): Tag[] {
  const tags: Tag[] = [];
  let match: RegExpExecArray | null;

  TAG_REGEX.lastIndex = 0;

  while ((match = TAG_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;

    const [original, tag] = match;

    tags.push({
      original: original!,
      tag: tag!,
      position: getPosition(content, match.index),
    });
  }

  return tags;
}

/**
 * Extract all headings from content
 */
export function extractHeadings(content: string): Heading[] {
  const headings: Heading[] = [];
  let match: RegExpExecArray | null;

  HEADING_REGEX.lastIndex = 0;

  while ((match = HEADING_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;

    const [, hashes, text] = match;

    headings.push({
      level: hashes!.length,
      text: text!.trim(),
      position: getPosition(content, match.index),
    });
  }

  return headings;
}

/**
 * Extract footnote definitions from content
 */
export function extractFootnotes(content: string): Footnote[] {
  const footnotes: Footnote[] = [];
  let match: RegExpExecArray | null;

  FOOTNOTE_DEF_REGEX.lastIndex = 0;

  while ((match = FOOTNOTE_DEF_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;

    const [, id, footnoteContent] = match;

    footnotes.push({
      id: id!,
      content: footnoteContent!.trim(),
      position: getPosition(content, match.index),
    });
  }

  return footnotes;
}

/**
 * Extract footnote references from content
 */
export function extractFootnoteRefs(content: string): FootnoteRef[] {
  const refs: FootnoteRef[] = [];
  let match: RegExpExecArray | null;

  FOOTNOTE_REF_REGEX.lastIndex = 0;

  while ((match = FOOTNOTE_REF_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;

    const [, id] = match;

    refs.push({
      id: id!,
      position: getPosition(content, match.index),
    });
  }

  return refs;
}

/**
 * Extract reference link definitions from content
 */
export function extractReferenceLinks(content: string): ReferenceLink[] {
  const refLinks: ReferenceLink[] = [];
  let match: RegExpExecArray | null;

  REFERENCE_LINK_DEF_REGEX.lastIndex = 0;

  while ((match = REFERENCE_LINK_DEF_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;

    const [, id, url, title] = match;

    refLinks.push({
      id: id!,
      url: url!,
      title: title?.trim(),
      position: getPosition(content, match.index),
    });
  }

  return refLinks;
}

/**
 * Extract list items from content
 */
export function extractListItems(content: string): ListItem[] {
  const items: ListItem[] = [];
  let match: RegExpExecArray | null;

  // First, extract task list items
  TASK_REGEX.lastIndex = 0;
  const taskPositions = new Set<number>();

  while ((match = TASK_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;

    const [, indent, , checkbox, text] = match;
    taskPositions.add(match.index);

    items.push({
      text: text!.trim(),
      ordered: false,
      level: Math.floor((indent?.length ?? 0) / 2),
      isTask: true,
      isCompleted: checkbox!.toLowerCase() === 'x',
      position: getPosition(content, match.index),
    });
  }

  // Then extract regular list items
  LIST_ITEM_REGEX.lastIndex = 0;

  while ((match = LIST_ITEM_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;
    if (taskPositions.has(match.index)) continue; // Skip if already processed as task

    const [, indent, marker, text] = match;
    const isOrdered = /^\d+\.$/.test(marker!);

    items.push({
      text: text!.trim(),
      ordered: isOrdered,
      order: isOrdered ? parseInt(marker!, 10) : undefined,
      level: Math.floor((indent?.length ?? 0) / 2),
      isTask: false,
      position: getPosition(content, match.index),
    });
  }

  return items.sort((a, b) => a.position.offset - b.position.offset);
}

/**
 * Extract blocks with IDs from content
 */
export function extractBlocks(content: string): Block[] {
  const blocks: Block[] = [];
  let match: RegExpExecArray | null;

  BLOCK_ID_REGEX.lastIndex = 0;

  while ((match = BLOCK_ID_REGEX.exec(content)) !== null) {
    if (isInsideCode(content, match.index)) continue;

    const [, blockContent, id] = match;

    blocks.push({
      id: id!,
      content: blockContent!.trim(),
      position: getPosition(content, match.index),
    });
  }

  return blocks;
}

/**
 * Extract sections from content (divided by headings)
 */
export function extractSections(content: string): Section[] {
  const headings = extractHeadings(content);
  const lines = content.split('\n');
  const totalLines = lines.length;

  if (headings.length === 0) {
    // No headings - entire content is one section
    return [{
      heading: null,
      content,
      children: [],
      startLine: 1,
      endLine: totalLines,
    }];
  }

  const sections: Section[] = [];

  // Content before first heading (if any)
  if (headings[0]!.position.line > 1) {
    const endLine = headings[0]!.position.line - 1;
    sections.push({
      heading: null,
      content: lines.slice(0, endLine).join('\n'),
      children: [],
      startLine: 1,
      endLine,
    });
  }

  // Process each heading
  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i]!;
    const startLine = heading.position.line;

    // Find the end of this section
    let endLine = totalLines;
    for (let j = i + 1; j < headings.length; j++) {
      // Section ends at next heading of same or higher level
      if (headings[j]!.level <= heading.level) {
        endLine = headings[j]!.position.line - 1;
        break;
      }
    }

    // Find children (nested headings)
    const children: Section[] = [];
    for (let j = i + 1; j < headings.length; j++) {
      if (headings[j]!.level <= heading.level) break;
      if (headings[j]!.level === heading.level + 1) {
        // Direct child - will be processed in main loop
      }
    }

    sections.push({
      heading,
      content: lines.slice(startLine - 1, endLine).join('\n'),
      children, // Simplified - not implementing full tree for now
      startLine,
      endLine,
    });
  }

  return sections;
}

/**
 * Extract links from frontmatter properties
 */
export function extractFrontmatterLinks(frontmatter: Record<string, unknown>): Link[] {
  const links: Link[] = [];

  function processValue(value: unknown, path: string): void {
    if (typeof value === 'string') {
      // Check for WikiLinks in the string
      let match: RegExpExecArray | null;
      WIKILINK_REGEX.lastIndex = 0;

      while ((match = WIKILINK_REGEX.exec(value)) !== null) {
        const [original, target, heading, blockId, displayText] = match;

        links.push({
          original: original!,
          target: target!.trim(),
          displayText: displayText?.trim(),
          type: 'wikilink',
          hasHeading: !!heading,
          heading: heading?.trim(),
          hasBlock: !!blockId,
          blockId: blockId?.trim(),
          position: { line: 0, column: 0, offset: 0 }, // Frontmatter doesn't have meaningful positions
        });
      }

      // Check for Markdown links
      MARKDOWN_LINK_REGEX.lastIndex = 0;

      while ((match = MARKDOWN_LINK_REGEX.exec(value)) !== null) {
        const [original, displayText, url] = match;
        const isUrl = url!.startsWith('http://') || url!.startsWith('https://');

        links.push({
          original: original!,
          target: url!,
          displayText: displayText!.trim(),
          type: isUrl ? 'url' : 'markdown',
          hasHeading: false,
          hasBlock: false,
          position: { line: 0, column: 0, offset: 0 },
        });
      }
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => processValue(item, `${path}[${index}]`));
    } else if (value && typeof value === 'object') {
      Object.entries(value as Record<string, unknown>).forEach(([key, val]) =>
        processValue(val, path ? `${path}.${key}` : key)
      );
    }
  }

  processValue(frontmatter, '');

  return links;
}

/**
 * Extract all metadata from note content
 */
export function extractMetadata(
  content: string,
  frontmatter: Record<string, unknown> = {}
): NoteMetadata {
  return {
    links: extractLinks(content),
    embeds: extractEmbeds(content),
    tags: extractTags(content),
    headings: extractHeadings(content),
    footnotes: extractFootnotes(content),
    footnoteRefs: extractFootnoteRefs(content),
    referenceLinks: extractReferenceLinks(content),
    listItems: extractListItems(content),
    blocks: extractBlocks(content),
    sections: extractSections(content),
    frontmatterLinks: extractFrontmatterLinks(frontmatter),
  };
}

/**
 * Create an empty metadata object
 */
export function createEmptyMetadata(): NoteMetadata {
  return {
    links: [],
    embeds: [],
    tags: [],
    headings: [],
    footnotes: [],
    footnoteRefs: [],
    referenceLinks: [],
    listItems: [],
    blocks: [],
    sections: [],
    frontmatterLinks: [],
  };
}

