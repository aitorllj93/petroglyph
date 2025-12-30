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

