import { InvalidFrontmatterError } from '../errors';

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
  return `---\n${yamlContent}\n---\n${content}`;
}

/**
 * Simple YAML parser supporting common types
 */
function parseYaml(raw: string): Record<string, unknown> {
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
      const value = parseYamlValue(arrayItemMatch[2]!.trim());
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
        result[currentKey] = parseInlineArray(arrayContent);
        currentKey = null;
      } else if (rawValue === '') {
        // Start of multiline array or empty value
        currentArray = [];
      } else {
        result[currentKey] = parseYamlValue(rawValue);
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
function parseYamlValue(value: string): unknown {
  // Null
  if (value === 'null' || value === '~' || value === '') {
    return null;
  }

  // Boolean
  if (value === 'true') return true;
  if (value === 'false') return false;

  // Quoted string
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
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
function parseInlineArray(content: string): unknown[] {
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
      items.push(parseYamlValue(current.trim()));
      current = '';
    } else {
      current += char;
    }
  }

  if (current.trim()) {
    items.push(parseYamlValue(current.trim()));
  }

  return items;
}

/**
 * Simple YAML stringifier
 */
function stringifyYaml(obj: Record<string, unknown>, indent = 0): string {
  const lines: string[] = [];
  const prefix = '  '.repeat(indent);

  for (const [key, value] of Object.entries(obj)) {
    if (value === null || value === undefined) {
      lines.push(`${prefix}${key}: null`);
    } else if (typeof value === 'boolean') {
      lines.push(`${prefix}${key}: ${value}`);
    } else if (typeof value === 'number') {
      lines.push(`${prefix}${key}: ${value}`);
    } else if (typeof value === 'string') {
      // Use quotes if string contains special characters
      if (value.includes(':') || value.includes('#') || value.includes('\n')) {
        lines.push(`${prefix}${key}: "${value.replace(/"/g, '\\"')}"`);
      } else {
        lines.push(`${prefix}${key}: ${value}`);
      }
    } else if (Array.isArray(value)) {
      if (value.length === 0) {
        lines.push(`${prefix}${key}: []`);
      } else if (value.every((v) => typeof v !== 'object' || v === null)) {
        // Simple array - use inline format
        const items = value.map((v) => {
          if (typeof v === 'string') return `"${v}"`;
          return String(v);
        });
        lines.push(`${prefix}${key}: [${items.join(', ')}]`);
      } else {
        // Complex array - use multiline format
        lines.push(`${prefix}${key}:`);
        for (const item of value) {
          if (typeof item === 'object' && item !== null) {
            lines.push(`${prefix}  - ${stringifyYaml(item as Record<string, unknown>, indent + 2).trim()}`);
          } else {
            lines.push(`${prefix}  - ${item}`);
          }
        }
      }
    } else if (typeof value === 'object') {
      lines.push(`${prefix}${key}:`);
      lines.push(stringifyYaml(value as Record<string, unknown>, indent + 1));
    }
  }

  return lines.join('\n');
}

