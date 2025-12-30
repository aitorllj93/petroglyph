import type { Plugin } from 'unified';
import type { Root, Text, Html } from 'mdast';
import { visit } from 'unist-util-visit';

/**
 * Options for the Highlight plugin
 */
export interface RemarkHighlightOptions {
  /**
   * CSS class for highlighted text
   * @default 'obsidian-highlight'
   */
  className?: string;
}

/**
 * Regular expression to match ==highlighted text==
 */
const HIGHLIGHT_REGEX = /==([^=]+)==/g;

/**
 * A remark plugin that transforms Obsidian highlight syntax (==text==) into <mark> elements.
 *
 * Example:
 * This is ==highlighted== text.
 *
 * Becomes:
 * This is <mark class="obsidian-highlight">highlighted</mark> text.
 */
export const remarkHighlight: Plugin<[RemarkHighlightOptions?], Root> = (options = {}) => {
  const { className = 'obsidian-highlight' } = options;

  return (tree: Root) => {
    visit(tree, 'text', (node: Text, index, parent) => {
      if (!parent || index === undefined) return;

      const text = node.value;
      const matches: RegExpExecArray[] = [];

      HIGHLIGHT_REGEX.lastIndex = 0;

      let match: RegExpExecArray | null;
      while ((match = HIGHLIGHT_REGEX.exec(text)) !== null) {
        matches.push(match);
      }

      if (matches.length === 0) return;

      // Build new nodes
      const newNodes: (Text | Html)[] = [];
      let lastIndex = 0;

      for (const match of matches) {
        // Add text before the match
        if (match.index > lastIndex) {
          newNodes.push({
            type: 'text',
            value: text.slice(lastIndex, match.index),
          });
        }

        // Add the highlighted text as HTML
        const highlightedText = match[1]!;
        newNodes.push({
          type: 'html',
          value: `<mark class="${className}">${highlightedText}</mark>`,
        });

        lastIndex = match.index + match[0].length;
      }

      // Add remaining text
      if (lastIndex < text.length) {
        newNodes.push({
          type: 'text',
          value: text.slice(lastIndex),
        });
      }

      // Replace the node
      parent.children.splice(index, 1, ...newNodes);
    });
  };
};

export default remarkHighlight;

