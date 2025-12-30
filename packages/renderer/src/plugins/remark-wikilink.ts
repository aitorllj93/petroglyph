import type { Plugin } from 'unified';
import type { Root, Text, Link } from 'mdast';
import { visit } from 'unist-util-visit';
import type { LinkResolver, ResolvedLink } from '../types';

/**
 * Options for the WikiLink plugin
 */
export interface RemarkWikilinkOptions {
  /**
   * Function to resolve WikiLinks to their final URLs
   */
  linkResolver?: LinkResolver;

  /**
   * Source path for relative link resolution
   */
  sourcePath?: string;

  /**
   * CSS class prefix
   * @default 'obsidian'
   */
  classPrefix?: string;

  /**
   * CSS class to add to non-existing links
   * @default 'is-unresolved'
   */
  unresolvedClass?: string;
}

/**
 * Regular expression to match WikiLinks in text
 * Matches: [[target]], [[target|alias]], [[target#heading]], [[target^block]]
 */
const WIKILINK_REGEX = /\[\[([^\]|#^]+)(?:#([^\]|^]+))?(?:\^([^\]|]+))?(?:\|([^\]]+))?\]\]/g;

/**
 * Parse a WikiLink match into its components
 */
interface ParsedWikiLink {
  original: string;
  target: string;
  heading?: string;
  blockId?: string;
  alias?: string;
}

function parseWikiLink(match: RegExpExecArray): ParsedWikiLink {
  return {
    original: match[0],
    target: match[1]!.trim(),
    heading: match[2]?.trim(),
    blockId: match[3]?.trim(),
    alias: match[4]?.trim(),
  };
}

/**
 * Build the display text for a WikiLink
 */
function getDisplayText(parsed: ParsedWikiLink): string {
  if (parsed.alias) {
    return parsed.alias;
  }

  let text = parsed.target;

  // Remove folder path for display (show only filename)
  const lastSlash = text.lastIndexOf('/');
  if (lastSlash !== -1) {
    text = text.slice(lastSlash + 1);
  }

  if (parsed.heading) {
    text += ` > ${parsed.heading}`;
  }

  return text;
}

/**
 * Build the href for a WikiLink
 */
function buildHref(parsed: ParsedWikiLink, resolved: ResolvedLink | null): string {
  if (resolved) {
    let href = resolved.href;
    if (parsed.heading) {
      href += `#${encodeURIComponent(parsed.heading.toLowerCase().replace(/\s+/g, '-'))}`;
    }
    if (parsed.blockId) {
      href += `#^${parsed.blockId}`;
    }
    return href;
  }

  // Fallback: construct a simple href from the target
  let href = parsed.target;
  if (!href.endsWith('.md')) {
    href += '.md';
  }
  if (parsed.heading) {
    href += `#${encodeURIComponent(parsed.heading.toLowerCase().replace(/\s+/g, '-'))}`;
  }
  if (parsed.blockId) {
    href += `#^${parsed.blockId}`;
  }
  return href;
}

/**
 * A remark plugin that transforms WikiLinks ([[link]]) into standard markdown links.
 *
 * This plugin:
 * - Converts [[target]] to [target](target.md)
 * - Supports aliases: [[target|alias]] becomes [alias](target.md)
 * - Supports heading links: [[target#heading]]
 * - Supports block links: [[target^block]]
 * - Uses linkResolver for custom URL resolution
 * - Adds CSS classes for styling (internal links, unresolved links)
 */
export const remarkWikilink: Plugin<[RemarkWikilinkOptions?], Root> = (options = {}) => {
  const {
    linkResolver,
    sourcePath,
    classPrefix = 'obsidian',
    unresolvedClass = 'is-unresolved',
  } = options;

  return (tree: Root) => {
    visit(tree, 'text', (node: Text, index, parent) => {
      if (!parent || index === undefined) return;

      const text = node.value;
      const matches: Array<{ match: RegExpExecArray; parsed: ParsedWikiLink }> = [];

      // Reset regex state
      WIKILINK_REGEX.lastIndex = 0;

      let match: RegExpExecArray | null;
      while ((match = WIKILINK_REGEX.exec(text)) !== null) {
        matches.push({
          match,
          parsed: parseWikiLink(match),
        });
      }

      if (matches.length === 0) return;

      // Build new nodes to replace the text node
      const newNodes: (Text | Link)[] = [];
      let lastIndex = 0;

      for (const { match, parsed } of matches) {
        // Add text before the match
        if (match.index > lastIndex) {
          newNodes.push({
            type: 'text',
            value: text.slice(lastIndex, match.index),
          });
        }

        // Resolve the link
        const resolved = linkResolver ? linkResolver(parsed.target, sourcePath) : null;
        const href = buildHref(parsed, resolved);
        const displayText = getDisplayText(parsed);

        // Build CSS classes
        const classes: string[] = [`${classPrefix}-internal-link`];
        if (resolved && !resolved.exists) {
          classes.push(unresolvedClass);
        } else if (!resolved) {
          classes.push(unresolvedClass);
        }
        if (resolved?.className) {
          classes.push(resolved.className);
        }

        // Create the link node
        const linkNode: Link = {
          type: 'link',
          url: href,
          title: resolved?.title ?? null,
          children: [{ type: 'text', value: displayText }],
          data: {
            hProperties: {
              className: classes.join(' '),
              'data-href': parsed.target,
            },
          },
        };

        newNodes.push(linkNode);
        lastIndex = match.index + match[0].length;
      }

      // Add remaining text after the last match
      if (lastIndex < text.length) {
        newNodes.push({
          type: 'text',
          value: text.slice(lastIndex),
        });
      }

      // Replace the text node with new nodes
      parent.children.splice(index, 1, ...newNodes);
    });
  };
};

export default remarkWikilink;

