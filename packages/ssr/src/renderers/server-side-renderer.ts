import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';

import type {
  IConfigurableRenderer,
  RenderOptions,
  RenderResult,
  RenderMetadata,
  ServerSideRendererOptions,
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
 * Extended sanitization schema that allows Obsidian-specific classes and attributes
 */
const obsidianSanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    '*': [
      ...(defaultSchema.attributes?.['*'] ?? []),
      'className',
      'class',
      'dataHref',
      'dataEmbed',
      'dataHeading',
      'dataBlock',
      'dataCallout',
      'dataIcon',
    ],
    a: [
      ...(defaultSchema.attributes?.['a'] ?? []),
      'className',
      'class',
      'dataHref',
    ],
    div: [
      ...(defaultSchema.attributes?.['div'] ?? []),
      'className',
      'class',
      'dataEmbed',
      'dataHeading',
      'dataBlock',
      'dataCallout',
    ],
    span: [
      ...(defaultSchema.attributes?.['span'] ?? []),
      'className',
      'class',
      'dataIcon',
    ],
    img: [
      ...(defaultSchema.attributes?.['img'] ?? []),
      'loading',
      'width',
      'height',
    ],
    audio: ['controls', 'src'],
    video: ['controls', 'src', 'width', 'height'],
    iframe: ['src', 'type', 'width', 'height'],
    details: ['open', 'className', 'class', 'dataCallout'],
    summary: ['className', 'class'],
    mark: ['className', 'class'],
  },
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    'mark',
    'details',
    'summary',
    'audio',
    'video',
    'iframe',
    'span',
  ],
};

/**
 * ServerSideRenderer - A comprehensive Markdown to HTML renderer with Obsidian support.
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
export class ServerSideRenderer implements IConfigurableRenderer {
  private linkResolver?: LinkResolver;
  private embedResolver?: EmbedResolver;
  private readonly sanitize: boolean;
  private readonly gfm: boolean;
  private readonly basePath?: string;
  private readonly classPrefix: string;
  private _isConfigured: boolean = false;

  constructor(options: ServerSideRendererOptions = {}) {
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
      const parsed = this.parseYaml(rawFrontmatter);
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
   * Simple YAML parser for frontmatter
   */
  private parseYaml(raw: string): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    const lines = raw.split(/\r?\n/);

    let currentKey: string | null = null;
    let currentArray: unknown[] | null = null;

    for (const line of lines) {
      if (line.trim() === '') continue;

      const arrayItemMatch = line.match(/^(\s*)-\s*(.*)$/);
      if (arrayItemMatch && currentKey && currentArray) {
        const value = this.parseYamlValue(arrayItemMatch[2]!.trim());
        currentArray.push(value);
        continue;
      }

      const keyValueMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_-]*):\s*(.*)$/);
      if (keyValueMatch) {
        if (currentKey && currentArray) {
          result[currentKey] = currentArray;
          currentArray = null;
        }

        currentKey = keyValueMatch[1]!;
        const rawValue = keyValueMatch[2]!.trim();

        if (rawValue.startsWith('[') && rawValue.endsWith(']')) {
          const arrayContent = rawValue.slice(1, -1);
          result[currentKey] = this.parseInlineArray(arrayContent);
          currentKey = null;
        } else if (rawValue === '') {
          currentArray = [];
        } else {
          result[currentKey] = this.parseYamlValue(rawValue);
          currentKey = null;
        }
      }
    }

    if (currentKey && currentArray) {
      result[currentKey] = currentArray;
    }

    return result;
  }

  private parseYamlValue(value: string): unknown {
    if (value === 'null' || value === '~' || value === '') return null;
    if (value === 'true') return true;
    if (value === 'false') return false;
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      return value.slice(1, -1);
    }
    const num = Number(value);
    if (!isNaN(num) && value !== '') return num;
    return value;
  }

  private parseInlineArray(content: string): unknown[] {
    if (content.trim() === '') return [];
    const items: unknown[] = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';
    let depth = 0;

    for (const char of content) {
      if ((char === '"' || char === "'") && depth === 0) {
        if (!inQuotes) {
          inQuotes = true;
          quoteChar = char;
        } else if (char === quoteChar) {
          inQuotes = false;
        }
        current += char;
      } else if (char === '[') {
        depth++;
        current += char;
      } else if (char === ']') {
        depth--;
        current += char;
      } else if (char === ',' && !inQuotes && depth === 0) {
        items.push(this.parseYamlValue(current.trim()));
        current = '';
      } else {
        current += char;
      }
    }

    if (current.trim()) {
      items.push(this.parseYamlValue(current.trim()));
    }

    return items;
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

  /**
   * Render content synchronously
   */
  renderSync(content: string, options?: RenderOptions): RenderResult {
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

    // Build and run the processor synchronously
    const processor = this.buildProcessor(options?.sourcePath);
    const result = processor.processSync(processedContent);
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

