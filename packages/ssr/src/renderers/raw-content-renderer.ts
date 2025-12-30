import type { IRenderer, RenderOptions, RenderResult, RenderMetadata } from '../types';
import { FrontmatterParseError } from '../errors';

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
 * - Supports both sync and async rendering
 *
 * Useful for:
 * - Testing and debugging
 * - Cases where no markdown processing is needed
 * - As a base for more complex renderers
 */
export class RawContentRenderer implements IRenderer {
  private readonly frontmatterParser: (raw: string) => Record<string, unknown>;

  constructor(options?: RawContentRendererOptions) {
    this.frontmatterParser = options?.frontmatterParser ?? this.defaultFrontmatterParser;
  }

  /**
   * Render content asynchronously
   */
  async render(content: string, options?: RenderOptions): Promise<RenderResult> {
    return this.renderSync(content, options);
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

  /**
   * Default YAML frontmatter parser.
   * Parses simple key: value pairs, supporting:
   * - Strings (quoted and unquoted)
   * - Numbers
   * - Booleans
   * - Arrays (inline and multiline)
   * - Null values
   */
  private defaultFrontmatterParser(raw: string): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    const lines = raw.split(/\r?\n/);

    let currentKey: string | null = null;
    let currentArray: unknown[] | null = null;

    for (const line of lines) {
      // Skip empty lines
      if (line.trim() === '') continue;

      // Check for array item (starts with -)
      const arrayItemMatch = line.match(/^(\s*)-\s*(.*)$/);
      if (arrayItemMatch && currentKey && currentArray) {
        const value = this.parseValue(arrayItemMatch[2]!.trim());
        currentArray.push(value);
        continue;
      }

      // Check for key: value pair
      const keyValueMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_-]*):\s*(.*)$/);
      if (keyValueMatch) {
        // Save previous array if exists
        if (currentKey && currentArray) {
          result[currentKey] = currentArray;
          currentArray = null;
        }

        currentKey = keyValueMatch[1]!;
        const rawValue = keyValueMatch[2]!.trim();

        // Check for inline array
        if (rawValue.startsWith('[') && rawValue.endsWith(']')) {
          const arrayContent = rawValue.slice(1, -1);
          result[currentKey] = this.parseInlineArray(arrayContent);
          currentKey = null;
        } else if (rawValue === '') {
          // Start of multiline array or empty value
          currentArray = [];
        } else {
          result[currentKey] = this.parseValue(rawValue);
          currentKey = null;
        }
      }
    }

    // Save final array if exists
    if (currentKey && currentArray) {
      result[currentKey] = currentArray;
    }

    return result;
  }

  /**
   * Parse a single YAML value
   */
  private parseValue(value: string): unknown {
    // Null
    if (value === 'null' || value === '~' || value === '') {
      return null;
    }

    // Boolean
    if (value === 'true') return true;
    if (value === 'false') return false;

    // Quoted string
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      return value.slice(1, -1);
    }

    // Number
    const num = Number(value);
    if (!isNaN(num) && value !== '') {
      return num;
    }

    // Plain string
    return value;
  }

  /**
   * Parse an inline YAML array like [a, b, c]
   */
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
        items.push(this.parseValue(current.trim()));
        current = '';
      } else {
        current += char;
      }
    }

    if (current.trim()) {
      items.push(this.parseValue(current.trim()));
    }

    return items;
  }
}

