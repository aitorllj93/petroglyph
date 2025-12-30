import type { Plugin } from 'unified';
import type { Root, Blockquote, Paragraph, Text, Html } from 'mdast';
import { visit } from 'unist-util-visit';

/**
 * Options for the Callout plugin
 */
export interface RemarkCalloutOptions {
  /**
   * CSS class prefix
   * @default 'obsidian'
   */
  classPrefix?: string;

  /**
   * Custom callout types configuration
   */
  calloutTypes?: Record<string, CalloutTypeConfig>;
}

/**
 * Configuration for a callout type
 */
export interface CalloutTypeConfig {
  /** Alias types that map to this type */
  aliases?: string[];
  /** Default icon class */
  icon?: string;
}

/**
 * Default callout types with their aliases
 */
const DEFAULT_CALLOUT_TYPES: Record<string, CalloutTypeConfig> = {
  note: { aliases: [], icon: 'pencil' },
  abstract: { aliases: ['summary', 'tldr'], icon: 'clipboard-list' },
  info: { aliases: [], icon: 'info' },
  todo: { aliases: [], icon: 'check-circle' },
  tip: { aliases: ['hint', 'important'], icon: 'flame' },
  success: { aliases: ['check', 'done'], icon: 'check' },
  question: { aliases: ['help', 'faq'], icon: 'help-circle' },
  warning: { aliases: ['caution', 'attention'], icon: 'alert-triangle' },
  failure: { aliases: ['fail', 'missing'], icon: 'x' },
  danger: { aliases: ['error'], icon: 'zap' },
  bug: { aliases: [], icon: 'bug' },
  example: { aliases: [], icon: 'list' },
  quote: { aliases: ['cite'], icon: 'quote' },
};

/**
 * Parse a callout header line
 * Format: [!TYPE] or [!TYPE|metadata] or [!TYPE] Title or [!TYPE]+ Title (collapsible open) or [!TYPE]- Title (collapsible closed)
 */
interface ParsedCallout {
  type: string;
  metadata?: string;
  title?: string;
  foldable: boolean;
  defaultOpen: boolean;
}

function parseCalloutHeader(text: string): ParsedCallout | null {
  // Match [!type] with optional |metadata, optional +/- and title
  // Examples: [!NOTE], [!QUOTE|badge], [!TIP]+ Pro Tip, [!WARNING|urgent]- Important
  const match = text.match(/^\[!([a-zA-Z]+)(?:\|([^\]]+))?\]([+-])?\s*(.*)?$/);

  if (!match) return null;

  return {
    type: match[1]!.toLowerCase(),
    metadata: match[2]?.trim() || undefined,
    title: match[4]?.trim() || undefined,
    foldable: match[3] !== undefined,
    defaultOpen: match[3] === '+',
  };
}

/**
 * Resolve callout type (handling aliases)
 */
function resolveCalloutType(
  type: string,
  customTypes: Record<string, CalloutTypeConfig>
): string {
  const allTypes = { ...DEFAULT_CALLOUT_TYPES, ...customTypes };

  // Direct match
  if (allTypes[type]) {
    return type;
  }

  // Check aliases
  for (const [mainType, config] of Object.entries(allTypes)) {
    if (config.aliases?.includes(type)) {
      return mainType;
    }
  }

  // Return original type (unknown callout)
  return type;
}

/**
 * Get the icon for a callout type
 */
function getCalloutIcon(
  type: string,
  customTypes: Record<string, CalloutTypeConfig>
): string {
  const allTypes = { ...DEFAULT_CALLOUT_TYPES, ...customTypes };
  return allTypes[type]?.icon ?? 'info';
}

/**
 * Escape HTML special characters
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Convert blockquote children to HTML content (simplified)
 * Converts line breaks within paragraphs to <br> tags for proper rendering
 */
function contentToHtml(children: Blockquote['children'], skipFirst: boolean): string {
  const nodes = skipFirst ? children.slice(1) : children;

  const parts: string[] = [];

  for (const node of nodes) {
    if (node.type === 'paragraph') {
      const textContent = node.children
        .map(child => {
          if (child.type === 'text') {
            // Escape HTML and convert newlines to <br>
            return escapeHtml((child as Text).value).replace(/\n/g, '<br>\n');
          }
          if (child.type === 'html') return (child as unknown as Html).value;
          return '';
        })
        .join('');
      parts.push(`<p>${textContent}</p>`);
    } else if (node.type === 'html') {
      parts.push((node as unknown as Html).value);
    }
  }

  return parts.join('\n');
}

/**
 * A remark plugin that transforms Obsidian callouts into HTML.
 *
 * Obsidian callouts are blockquotes that start with [!type]:
 * > [!NOTE]
 * > This is a note callout
 *
 * This plugin transforms them into semantic HTML with appropriate classes.
 */
export const remarkCallout: Plugin<[RemarkCalloutOptions?], Root> = (options = {}) => {
  const {
    classPrefix = 'obsidian',
    calloutTypes = {},
  } = options;

  return (tree: Root) => {
    visit(tree, 'blockquote', (node: Blockquote, index, parent) => {
      if (!parent || index === undefined) return;

      // Check if this blockquote starts with a callout marker
      const firstChild = node.children[0];
      if (!firstChild || firstChild.type !== 'paragraph') return;

      const para = firstChild as Paragraph;
      const firstTextNode = para.children[0];
      if (!firstTextNode || firstTextNode.type !== 'text') return;

      // Try to parse as callout
      const textValue = (firstTextNode as Text).value;
      const firstLine = textValue.split('\n')[0]!;
      const parsed = parseCalloutHeader(firstLine);

      if (!parsed) return;

      // This is a callout! Transform it
      const resolvedType = resolveCalloutType(parsed.type, calloutTypes);
      const icon = getCalloutIcon(resolvedType, calloutTypes);
      const title = parsed.title || resolvedType.charAt(0).toUpperCase() + resolvedType.slice(1);

      // Build the callout HTML
      const classes = [
        `${classPrefix}-callout`,
        `${classPrefix}-callout-${resolvedType}`,
      ];

      if (parsed.foldable) {
        classes.push(`${classPrefix}-callout-foldable`);
      }

      // Get remaining content after the callout marker
      const remainingFirstLine = textValue.slice(firstLine.length + 1);

      // Build content
      let contentHtml = '';

      // Handle remaining text in first paragraph
      if (remainingFirstLine.trim()) {
        const escapedContent = escapeHtml(remainingFirstLine).replace(/\n/g, '<br>\n');
        contentHtml += `<p>${escapedContent}</p>\n`;
      } else if (para.children.length > 1) {
        // Handle other children in first paragraph
        const restContent = (para.children.slice(1) as Text[])
          .map(child => {
            if (child.type === 'text') {
              return escapeHtml(child.value).replace(/\n/g, '<br>\n');
            }
            return '';
          })
          .join('');
        if (restContent.trim()) {
          contentHtml += `<p>${restContent}</p>\n`;
        }
      }

      // Add remaining blockquote children
      if (node.children.length > 1) {
        contentHtml += contentToHtml(node.children, true);
      }

      // Build the final HTML
      let html: string;
      const metadataAttr = parsed.metadata ? ` data-callout-metadata="${parsed.metadata}"` : '';

      if (parsed.foldable) {
        const openAttr = parsed.defaultOpen ? ' open' : '';
        html = `<details class="${classes.join(' ')}" data-callout="${resolvedType}"${metadataAttr}${openAttr}>
  <summary class="${classPrefix}-callout-title">
    <span class="${classPrefix}-callout-icon" data-icon="${icon}"></span>
    <span class="${classPrefix}-callout-title-text">${title}</span>
  </summary>
  <div class="${classPrefix}-callout-content">
    ${contentHtml}
  </div>
</details>`;
      } else {
        html = `<div class="${classes.join(' ')}" data-callout="${resolvedType}"${metadataAttr}>
  <div class="${classPrefix}-callout-title">
    <span class="${classPrefix}-callout-icon" data-icon="${icon}"></span>
    <span class="${classPrefix}-callout-title-text">${title}</span>
  </div>
  <div class="${classPrefix}-callout-content">
    ${contentHtml}
  </div>
</div>`;
      }

      // Replace the blockquote with HTML
      const htmlNode: Html = {
        type: 'html',
        value: html,
      };

      parent.children.splice(index, 1, htmlNode);
    });
  };
};

export default remarkCallout;

