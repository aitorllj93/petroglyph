/**
 * Check if a file path is a markdown file
 * @param path - File path to check
 * @returns True if the file is a markdown file
 */
export function isMarkdownFile(path: string): boolean {
  return path.endsWith('.md');
}

/**
 * Get all markdown files from a list of file paths
 * @param paths - List of file paths
 * @returns Filtered list of markdown files
 */
export function filterMarkdownFiles(paths: string[]): string[] {
  return paths.filter(isMarkdownFile);
}

/**
 * Check if content matches a search term
 * @param content - Content to search in
 * @param term - Search term
 * @param caseSensitive - Whether to match case
 * @returns True if the term is found
 */
export function contentMatches(
  content: string,
  term: string,
  caseSensitive = false
): boolean {
  if (caseSensitive) {
    return content.includes(term);
  }
  return content.toLowerCase().includes(term.toLowerCase());
}

/**
 * Check if a filename matches a search term
 * @param filename - Filename to search
 * @param term - Search term
 * @param caseSensitive - Whether to match case
 * @returns True if the term is found in the filename
 */
export function filenameMatches(
  filename: string,
  term: string,
  caseSensitive = false
): boolean {
  // Remove .md extension for matching
  const nameWithoutExt = filename.endsWith('.md')
    ? filename.slice(0, -3)
    : filename;

  if (caseSensitive) {
    return nameWithoutExt.includes(term);
  }
  return nameWithoutExt.toLowerCase().includes(term.toLowerCase());
}

/**
 * Represents a match location within text
 */
export interface TextMatch {
  /** The matching text */
  text: string;
  /** Start index in the source text */
  start: number;
  /** End index in the source text */
  end: number;
}

/**
 * Find all occurrences of a search term in text
 * @param text - Text to search in
 * @param term - Search term
 * @param caseSensitive - Whether to match case
 * @returns Array of matches with positions
 */
export function findMatches(
  text: string,
  term: string,
  caseSensitive = false
): TextMatch[] {
  if (!term) return [];

  const matches: TextMatch[] = [];
  const searchText = caseSensitive ? text : text.toLowerCase();
  const searchTerm = caseSensitive ? term : term.toLowerCase();

  let startIndex = 0;
  let index: number;

  while ((index = searchText.indexOf(searchTerm, startIndex)) !== -1) {
    matches.push({
      text: text.slice(index, index + term.length),
      start: index,
      end: index + term.length,
    });
    startIndex = index + 1;
  }

  return matches;
}

