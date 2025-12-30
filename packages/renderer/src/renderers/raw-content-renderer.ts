import type { IRenderer, RenderOptions, RenderResult, RenderMetadata } from '../types';
import { FrontmatterParseError } from '../errors';
import { parseYaml } from '@petroglyph/utils/yaml';


/**
 * Regular expression to match YAML frontmatter at the start of content.
 * Matches content between opening `---` (at start) and closing `---`.
 * Supports empty frontmatter (just ---\n---) and content with or without trailing newline.
 */
const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)|^---\r?\n---(?:\r?\n|$)/;

/**
 * Options specific to RawContentRenderer
 */
export interface RawContentRendererOptions {
  /**
   * Custom frontmatter parser function.
   * If not provided, a simple YAML parser is used.
   */
  frontmatterParser?: (raw: string) => Record<string, unknown>;
}

/**
 * A simple renderer that returns content as-is with optional frontmatter extraction.
 *
 * This renderer:
 * - Returns the content without any transformation
 * - Optionally extracts and parses YAML frontmatter
 * - Preserves all whitespace and formatting
 *
 * Useful for:
 * - Testing and debugging
 * - Cases where no markdown processing is needed
 * - As a base for more complex renderers
 */
export class RawContentRenderer implements IRenderer {
  private readonly frontmatterParser: (raw: string) => Record<string, unknown>;

  constructor(options?: RawContentRendererOptions) {
    this.frontmatterParser = options?.frontmatterParser ?? parseYaml;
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

    const endTime = performance.now();

    const metadata: RenderMetadata = {
      renderTime: endTime - startTime,
      hasFrontmatter,
    };

    if (frontmatter !== undefined) {
      metadata.frontmatter = frontmatter;
    }

    return {
      content: processedContent,
      metadata,
    };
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

    // match[1] will be undefined for empty frontmatter (---\n---)
    const rawFrontmatter = match[1] ?? '';
    const contentWithoutFrontmatter = content.slice(match[0].length);

    if (rawFrontmatter === '') {
      return {
        content: contentWithoutFrontmatter,
        frontmatter: {},
        hasFrontmatter: true,
      };
    }

    try {
      const parsed = this.frontmatterParser(rawFrontmatter);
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
}

