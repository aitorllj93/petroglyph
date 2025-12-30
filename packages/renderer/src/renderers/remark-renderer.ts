import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
import rehypeStringify from 'rehype-stringify';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { parseYaml } from '@petroglyph/utils/yaml';

import type {
  IConfigurableRenderer,
  RenderOptions,
  RenderResult,
  RenderMetadata,
  RemarkRendererOptions,
  LinkResolver,
  EmbedResolver,
  ResolverConfig,
} from '../types';
import { FrontmatterParseError } from '../errors';
import { remarkWikilink } from '../plugins/remark-wikilink';
import { remarkEmbed } from '../plugins/remark-embed';
import { remarkCallout } from '../plugins/remark-callout';
import { remarkHighlight } from '../plugins/remark-highlight';

/**
 * Regular expression to match YAML frontmatter at the start of content.
 */
const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)|^---\r?\n---(?:\r?\n|$)/;

/**
 * Extended sanitization schema that allows Obsidian-specific classes and attributes.
 * When an attribute is listed as a string (e.g., 'className'), any value is allowed.
 * We override element-specific attributes to avoid the default schema's value restrictions.
 */
const obsidianSanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    // Global attributes allowed on any element
    '*': [
      ...(defaultSchema.attributes?.['*'] ?? []),
      'className',
      'dataHref',
      'dataEmbed',
      'dataHeading',
      'dataBlock',
      'dataCallout',
      'dataCalloutMetadata',
      'dataIcon',
    ],
    // Override 'a' to allow any className (default schema restricts to specific values)
    a: [
      'ariaDescribedBy',
      'ariaLabel',
      'ariaLabelledBy',
      'dataFootnoteBackref',
      'dataFootnoteRef',
      'className',
      'href',
      'dataHref',
    ],
    // Override 'div' to allow any className
    div: [
      ...(defaultSchema.attributes?.['div'] ?? []),
      'className',
      'dataEmbed',
      'dataHeading',
      'dataBlock',
      'dataCallout',
      'dataCalloutMetadata',
    ],
    span: [
      'className',
      'dataIcon',
    ],
    img: [
      ...(defaultSchema.attributes?.['img'] ?? []),
      'loading',
      'width',
      'height',
      'className',
    ],
    audio: ['className', 'controls', 'src'],
    video: ['className', 'controls', 'src', 'width', 'height'],
    iframe: ['className', 'src', 'type', 'width', 'height'],
    details: ['open', 'className', 'dataCallout', 'dataCalloutMetadata'],
    summary: ['className'],
    mark: ['className'],
  },
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    'mark',
    'audio',
    'video',
    'iframe',
  ],
};

/**
 * RemarkRenderer - A comprehensive Markdown to HTML renderer with Obsidian support.
 *
 * Features:
 * - Full Markdown parsing via remark
 * - GitHub Flavored Markdown (tables, strikethrough, task lists, autolinks)
 * - WikiLink transformation ([[link]] and [[link|alias]])
 * - Embedded content (![[embed]])
 * - Obsidian callouts (> [!NOTE])
 * - Highlight syntax (==text==)
 * - Configurable link and embed resolution
 * - Optional HTML sanitization
 * - Auto-configuration when used with createCave
 */
export class RemarkRenderer implements IConfigurableRenderer {
  private linkResolver?: LinkResolver;
  private embedResolver?: EmbedResolver;
  private readonly sanitize: boolean;
  private readonly gfm: boolean;
  private readonly basePath?: string;
  private readonly classPrefix: string;
  private _isConfigured: boolean = false;

  constructor(options: RemarkRendererOptions = {}) {
    this.linkResolver = options.linkResolver;
    this.embedResolver = options.embedResolver;
    this.sanitize = options.sanitize ?? true;
    this.gfm = options.gfm ?? true;
    this.basePath = options.basePath;
    this.classPrefix = options.classPrefix ?? 'obsidian';

    // Mark as configured if resolvers were provided
    if (options.linkResolver || options.embedResolver) {
      this._isConfigured = true;
    }
  }

  /**
   * Check if the renderer has been configured with resolvers
   */
  get isConfigured(): boolean {
    return this._isConfigured;
  }

  /**
   * Configure the renderer with resolvers.
   * Called automatically by createCave when a file system is provided.
   *
   * @param config - Resolver configuration
   */
  configure(config: ResolverConfig): void {
    if (config.linkResolver) {
      this.linkResolver = config.linkResolver;
    }
    if (config.embedResolver) {
      this.embedResolver = config.embedResolver;
    }
    this._isConfigured = true;
  }

  /**
   * Build the unified processor pipeline
   */
  private buildProcessor(sourcePath?: string) {
    // Build the processor chain using any to avoid complex unified generics
    // Note: Order matters - embeds must be processed before wikilinks
    // because ![[embed]] contains [[...]] which wikilink would match
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let processor: any = unified().use(remarkParse);

    // Add GFM support if enabled
    if (this.gfm) {
      processor = processor.use(remarkGfm);
    }

    // Add Obsidian plugins
    processor = processor
      .use(remarkEmbed, {
        embedResolver: this.embedResolver,
        sourcePath,
        classPrefix: this.classPrefix,
      })
      .use(remarkWikilink, {
        linkResolver: this.linkResolver,
        sourcePath,
        classPrefix: this.classPrefix,
      })
      .use(remarkCallout, {
        classPrefix: this.classPrefix,
      })
      .use(remarkHighlight, {
        className: `${this.classPrefix}-highlight`,
      });

    // Convert to HTML
    processor = processor.use(remarkRehype, { allowDangerousHtml: true });

    // Parse raw HTML nodes into proper hast elements
    // This is required for HTML generated by remark plugins (embeds, wikilinks, etc.)
    processor = processor.use(rehypeRaw);

    // Sanitize if enabled
    if (this.sanitize) {
      processor = processor.use(rehypeSanitize, obsidianSanitizeSchema);
    }

    // Stringify to HTML
    processor = processor.use(rehypeStringify, { allowDangerousHtml: true });

    return processor;
  }

  /**
   * Extract frontmatter from content
   */
  private extractFrontmatter(content: string): {
    content: string;
    frontmatter?: Record<string, unknown>;
    hasFrontmatter: boolean;
  } {
    const match = content.match(FRONTMATTER_REGEX);

    if (!match) {
      return {
        content,
        frontmatter: undefined,
        hasFrontmatter: false,
      };
    }

    const rawFrontmatter = match[1] ?? '';
    const contentWithoutFrontmatter = content.slice(match[0].length);

    try {
      const parsed = parseYaml(rawFrontmatter);
      return {
        content: contentWithoutFrontmatter,
        frontmatter: parsed,
        hasFrontmatter: true,
      };
    } catch (error) {
      throw new FrontmatterParseError(
        `Failed to parse frontmatter: ${error instanceof Error ? error.message : String(error)}`,
        rawFrontmatter,
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Render content asynchronously
   */
  async render(content: string, options?: RenderOptions): Promise<RenderResult> {
    const startTime = performance.now();
    const extractFrontmatter = options?.extractFrontmatter ?? true;

    let processedContent = content;
    let frontmatter: Record<string, unknown> | undefined;
    let hasFrontmatter = false;

    if (extractFrontmatter) {
      const extracted = this.extractFrontmatter(content);
      processedContent = extracted.content;
      frontmatter = extracted.frontmatter;
      hasFrontmatter = extracted.hasFrontmatter;
    }

    // Build and run the processor
    const processor = this.buildProcessor(options?.sourcePath);
    const result = await processor.process(processedContent);
    const html = String(result);

    const endTime = performance.now();

    const metadata: RenderMetadata = {
      renderTime: endTime - startTime,
      hasFrontmatter,
    };

    if (frontmatter !== undefined) {
      metadata.frontmatter = frontmatter;
    }

    return {
      content: html,
      metadata,
    };
  }

}

