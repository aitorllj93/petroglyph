import type { Plugin } from 'unified';
import type { Root, Text, Paragraph, Html } from 'mdast';
import { visit } from 'unist-util-visit';
import type { EmbedResolver, ResolvedEmbed } from '../types';

/**
 * Options for the Embed plugin
 */
export interface RemarkEmbedOptions {
  /**
   * Function to resolve embedded content.
   * Can be sync or async.
   */
  embedResolver?: EmbedResolver;

  /**
   * Source path for relative embed resolution
   */
  sourcePath?: string;

  /**
   * CSS class prefix
   * @default 'obsidian'
   */
  classPrefix?: string;

  /**
   * CSS class for non-existing embeds
   * @default 'is-unresolved'
   */
  unresolvedClass?: string;
}

/**
 * Regular expression to match embedded WikiLinks
 * Matches: ![[target]], ![[target|alias]], ![[target#heading]], ![[target^block]]
 */
const EMBED_REGEX = /!\[\[([^\]|#^]+)(?:#([^\]|^]+))?(?:\^([^\]|]+))?(?:\|([^\]]+))?\]\]/g;

/**
 * Parse an embed match into its components
 */
interface ParsedEmbed {
  original: string;
  target: string;
  heading?: string;
  blockId?: string;
  alias?: string;
}

function parseEmbed(match: RegExpExecArray): ParsedEmbed {
  return {
    original: match[0],
    target: match[1]!.trim(),
    heading: match[2]?.trim(),
    blockId: match[3]?.trim(),
    alias: match[4]?.trim(),
  };
}

/**
 * Determine the embed type from the file extension
 */
function getEmbedType(target: string): ResolvedEmbed['type'] {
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
 * Generate HTML for an image embed
 */
function renderImage(
  parsed: ParsedEmbed,
  resolved: ResolvedEmbed | null,
  classPrefix: string,
  unresolvedClass: string
): string {
  const src = resolved?.src ?? parsed.target;
  const alt = parsed.alias ?? resolved?.alt ?? parsed.target;
  const exists = resolved?.exists ?? false;

  const classes = [`${classPrefix}-embed`, `${classPrefix}-embed-image`];
  if (!exists) {
    classes.push(unresolvedClass);
  }

  let sizeAttrs = '';
  if (resolved?.width) {
    sizeAttrs += ` width="${resolved.width}"`;
  }
  if (resolved?.height) {
    sizeAttrs += ` height="${resolved.height}"`;
  }

  // Check for size in alias (e.g., ![[image.png|100x200]] or ![[image.png|100]])
  if (parsed.alias) {
    const sizeMatch = parsed.alias.match(/^(\d+)(?:x(\d+))?$/);
    if (sizeMatch) {
      sizeAttrs = ` width="${sizeMatch[1]}"`;
      if (sizeMatch[2]) {
        sizeAttrs += ` height="${sizeMatch[2]}"`;
      }
    }
  }

  return `<span class="${classes.join(' ')}"><img src="${src}" alt="${alt}"${sizeAttrs} loading="lazy" /></span>`;
}

/**
 * Generate HTML for an audio embed
 */
function renderAudio(
  parsed: ParsedEmbed,
  resolved: ResolvedEmbed | null,
  classPrefix: string,
  unresolvedClass: string
): string {
  const src = resolved?.src ?? parsed.target;
  const exists = resolved?.exists ?? false;

  const classes = [`${classPrefix}-embed`, `${classPrefix}-embed-audio`];
  if (!exists) {
    classes.push(unresolvedClass);
  }

  return `<span class="${classes.join(' ')}"><audio controls src="${src}"></audio></span>`;
}

/**
 * Generate HTML for a video embed
 */
function renderVideo(
  parsed: ParsedEmbed,
  resolved: ResolvedEmbed | null,
  classPrefix: string,
  unresolvedClass: string
): string {
  const src = resolved?.src ?? parsed.target;
  const exists = resolved?.exists ?? false;

  const classes = [`${classPrefix}-embed`, `${classPrefix}-embed-video`];
  if (!exists) {
    classes.push(unresolvedClass);
  }

  let sizeAttrs = '';
  if (resolved?.width) {
    sizeAttrs += ` width="${resolved.width}"`;
  }
  if (resolved?.height) {
    sizeAttrs += ` height="${resolved.height}"`;
  }

  return `<span class="${classes.join(' ')}"><video controls${sizeAttrs} src="${src}"></video></span>`;
}

/**
 * Generate HTML for a PDF embed
 */
function renderPdf(
  parsed: ParsedEmbed,
  resolved: ResolvedEmbed | null,
  classPrefix: string,
  unresolvedClass: string
): string {
  const src = resolved?.src ?? parsed.target;
  const exists = resolved?.exists ?? false;

  const classes = [`${classPrefix}-embed`, `${classPrefix}-embed-pdf`];
  if (!exists) {
    classes.push(unresolvedClass);
  }

  return `<span class="${classes.join(' ')}"><iframe src="${src}" type="application/pdf" width="100%" height="600px"></iframe></span>`;
}

/**
 * Generate HTML for a note embed
 */
function renderNote(
  parsed: ParsedEmbed,
  resolved: ResolvedEmbed | null,
  classPrefix: string,
  unresolvedClass: string
): string {
  const exists = resolved?.exists ?? false;

  const classes = [`${classPrefix}-embed`, `${classPrefix}-embed-note`];
  if (!exists) {
    classes.push(unresolvedClass);
  }

  // Build data attributes
  let dataAttrs = `data-embed="${parsed.target}"`;
  if (parsed.heading) {
    dataAttrs += ` data-heading="${parsed.heading}"`;
  }
  if (parsed.blockId) {
    dataAttrs += ` data-block="${parsed.blockId}"`;
  }

  if (resolved?.content) {
    // Note content was resolved - render it
    return `<div class="${classes.join(' ')}" ${dataAttrs}>${resolved.content}</div>`;
  }

  // Placeholder for unresolved note
  const displayName = parsed.alias ?? parsed.target;
  return `<div class="${classes.join(' ')}" ${dataAttrs}><span class="${classPrefix}-embed-link">${displayName}</span></div>`;
}

/**
 * Render an embed to HTML
 */
function renderEmbed(
  parsed: ParsedEmbed,
  resolved: ResolvedEmbed | null,
  classPrefix: string,
  unresolvedClass: string
): string {
  const type = resolved?.type ?? getEmbedType(parsed.target);

  switch (type) {
    case 'image':
      return renderImage(parsed, resolved, classPrefix, unresolvedClass);
    case 'audio':
      return renderAudio(parsed, resolved, classPrefix, unresolvedClass);
    case 'video':
      return renderVideo(parsed, resolved, classPrefix, unresolvedClass);
    case 'pdf':
      return renderPdf(parsed, resolved, classPrefix, unresolvedClass);
    case 'note':
    default:
      return renderNote(parsed, resolved, classPrefix, unresolvedClass);
  }
}

/**
 * Collect all embed matches from the tree
 */
interface EmbedMatch {
  node: Text;
  index: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  parent: any;
  matches: Array<{ match: RegExpExecArray; parsed: ParsedEmbed }>;
}

/**
 * A remark plugin that transforms embedded WikiLinks (![[embed]]) into HTML.
 *
 * This plugin:
 * - Converts ![[image.png]] to <img> tags
 * - Converts ![[audio.mp3]] to <audio> tags
 * - Converts ![[video.mp4]] to <video> tags
 * - Converts ![[note]] to embedded note content
 * - Supports aliases and size specifications
 * - Uses embedResolver for custom resolution (sync or async)
 */
export const remarkEmbed: Plugin<[RemarkEmbedOptions?], Root> = (options = {}) => {
  const {
    embedResolver,
    sourcePath,
    classPrefix = 'obsidian',
    unresolvedClass = 'is-unresolved',
  } = options;

  return async (tree: Root) => {
    // First pass: collect all embed matches
    const embedMatches: EmbedMatch[] = [];

    visit(tree, 'text', (node: Text, index, parent) => {
      if (!parent || index === undefined) return;

      const text = node.value;
      const matches: Array<{ match: RegExpExecArray; parsed: ParsedEmbed }> = [];

      // Reset regex state
      EMBED_REGEX.lastIndex = 0;

      let match: RegExpExecArray | null;
      while ((match = EMBED_REGEX.exec(text)) !== null) {
        matches.push({
          match,
          parsed: parseEmbed(match),
        });
      }

      if (matches.length > 0) {
        embedMatches.push({ node, index, parent, matches });
      }
    });

    if (embedMatches.length === 0) return;

    // Collect all unique embed targets for resolution
    const embedTargets = new Map<string, ParsedEmbed[]>();
    for (const embedMatch of embedMatches) {
      for (const { parsed } of embedMatch.matches) {
        if (!embedTargets.has(parsed.target)) {
          embedTargets.set(parsed.target, []);
        }
        embedTargets.get(parsed.target)!.push(parsed);
      }
    }

    // Resolve all embeds (supports async resolvers)
    const resolvedEmbeds = new Map<string, ResolvedEmbed | null>();
    if (embedResolver) {
      const resolutionPromises = Array.from(embedTargets.keys()).map(async (target) => {
        const result = await embedResolver(target, sourcePath);
        resolvedEmbeds.set(target, result);
      });
      await Promise.all(resolutionPromises);
    }

    // Second pass: replace nodes (process in reverse order to maintain indices)
    for (let i = embedMatches.length - 1; i >= 0; i--) {
      const { node, index, parent, matches } = embedMatches[i]!;
      const text = node.value;

      // Build new nodes
      const newNodes: (Text | Html | Paragraph)[] = [];
      let lastIndex = 0;

      for (const { match, parsed } of matches) {
        // Add text before the match
        if (match.index > lastIndex) {
          newNodes.push({
            type: 'text',
            value: text.slice(lastIndex, match.index),
          });
        }

        // Get the resolved embed
        const resolved = resolvedEmbeds.get(parsed.target) ?? null;

        // Render the embed as HTML
        const html = renderEmbed(parsed, resolved, classPrefix, unresolvedClass);

        newNodes.push({
          type: 'html',
          value: html,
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
    }
  };
};

export default remarkEmbed;

