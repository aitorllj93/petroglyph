import { parseYaml, stringifyYaml } from './yaml';

/**
 * Regular expression to match YAML frontmatter at the start of content.
 * Matches content between opening `---` (at start) and closing `---`.
 */
const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)|^---\r?\n---(?:\r?\n|$)/;

/**
 * Result of parsing frontmatter from content
 */
export interface ParsedFrontmatter {
  /** Parsed frontmatter object */
  frontmatter: Record<string, unknown>;
  /** Content without frontmatter */
  content: string;
  /** Whether frontmatter was present */
  hasFrontmatter: boolean;
}

/**
 * Thrown when frontmatter parsing or validation fails
 */
export class InvalidFrontmatterError extends Error {
  readonly rawFrontmatter?: string;
  readonly validationErrors?: unknown;

  constructor(message: string, rawFrontmatter?: string, validationErrors?: unknown) {
    super(message);
    this.name = 'InvalidFrontmatterError';
    this.rawFrontmatter = rawFrontmatter;
    this.validationErrors = validationErrors;
  }
}

/**
 * Parse frontmatter from markdown content
 * @param rawContent - Raw markdown content potentially containing frontmatter
 * @returns Parsed frontmatter and content
 */
export function parseFrontmatter(rawContent: string): ParsedFrontmatter {
  const match = rawContent.match(FRONTMATTER_REGEX);

  if (!match) {
    return {
      frontmatter: {},
      content: rawContent,
      hasFrontmatter: false,
    };
  }

  const rawFrontmatter = match[1] ?? '';
  const content = rawContent.slice(match[0].length);

  if (rawFrontmatter === '') {
    return {
      frontmatter: {},
      content,
      hasFrontmatter: true,
    };
  }

  try {
    const frontmatter = parseYaml(rawFrontmatter);
    return {
      frontmatter,
      content,
      hasFrontmatter: true,
    };
  } catch (error) {
    throw new InvalidFrontmatterError(
      `Failed to parse frontmatter: ${error instanceof Error ? error.message : String(error)}`,
      rawFrontmatter
    );
  }
}

/**
 * Serialize frontmatter and content to markdown
 * @param frontmatter - Frontmatter object
 * @param content - Content without frontmatter
 * @returns Complete markdown with frontmatter
 */
export function serializeFrontmatter(
  frontmatter: Record<string, unknown>,
  content: string
): string {
  const hasContent = Object.keys(frontmatter).length > 0;

  if (!hasContent) {
    return content;
  }

  const yamlContent = stringifyYaml(frontmatter);

  return `---\n${yamlContent}---\n${content}`;
}
