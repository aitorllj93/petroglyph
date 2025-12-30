/**
 * MIME type mapping for common file extensions
 */
const MIME_TYPES: Record<string, string> = {
  // Images
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  tiff: 'image/tiff',
  tif: 'image/tiff',
  avif: 'image/avif',

  // Audio
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wma: 'audio/x-ms-wma',
  aiff: 'audio/aiff',

  // Video
  mp4: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  wmv: 'video/x-ms-wmv',
  flv: 'video/x-flv',

  // Documents
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',

  // Archives
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  tar: 'application/x-tar',
  gz: 'application/gzip',

  // Text
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  xml: 'application/xml',
  html: 'text/html',
  htm: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  ts: 'text/typescript',

  // Fonts
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
  eot: 'application/vnd.ms-fontobject',

  // Other
  yaml: 'text/yaml',
  yml: 'text/yaml',
  toml: 'text/x-toml',
  ini: 'text/plain',
  log: 'text/plain',
};

/**
 * Text file extensions that can be read as UTF-8
 */
const TEXT_EXTENSIONS = new Set([
  'txt',
  'csv',
  'json',
  'xml',
  'html',
  'htm',
  'css',
  'js',
  'ts',
  'yaml',
  'yml',
  'toml',
  'ini',
  'log',
  'svg',
]);

/**
 * Image extensions
 */
const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'bmp',
  'ico',
  'tiff',
  'tif',
  'avif',
]);

/**
 * Audio extensions
 */
const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'ogg',
  'flac',
  'm4a',
  'aac',
  'wma',
  'aiff',
]);

/**
 * Video extensions
 */
const VIDEO_EXTENSIONS = new Set([
  'mp4',
  'webm',
  'ogv',
  'mov',
  'mkv',
  'avi',
  'wmv',
  'flv',
]);

/**
 * Get the file extension from a path (without the dot, lowercase)
 * @param path - File path
 * @returns Extension or empty string if none
 */
export function getExtension(path: string): string {
  const lastDot = path.lastIndexOf('.');
  const lastSlash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));

  // No dot, or dot is before the last slash (hidden file), or dot is at end
  if (lastDot === -1 || lastDot < lastSlash || lastDot === path.length - 1) {
    return '';
  }

  return path.substring(lastDot + 1).toLowerCase();
}

/**
 * Get the MIME type for a file extension
 * @param extension - File extension (without dot)
 * @returns MIME type or application/octet-stream for unknown
 */
export function getMimeType(extension: string): string {
  return MIME_TYPES[extension.toLowerCase()] ?? 'application/octet-stream';
}

/**
 * Check if a file extension is a text file
 * @param extension - File extension (without dot)
 * @returns True if text file
 */
export function isTextFile(extension: string): boolean {
  return TEXT_EXTENSIONS.has(extension.toLowerCase());
}

/**
 * Check if a file extension is an image
 * @param extension - File extension (without dot)
 * @returns True if image
 */
export function isImageFile(extension: string): boolean {
  return IMAGE_EXTENSIONS.has(extension.toLowerCase());
}

/**
 * Check if a file extension is audio
 * @param extension - File extension (without dot)
 * @returns True if audio
 */
export function isAudioFile(extension: string): boolean {
  return AUDIO_EXTENSIONS.has(extension.toLowerCase());
}

/**
 * Check if a file extension is video
 * @param extension - File extension (without dot)
 * @returns True if video
 */
export function isVideoFile(extension: string): boolean {
  return VIDEO_EXTENSIONS.has(extension.toLowerCase());
}

/**
 * Check if a path is a markdown file
 * @param path - File path
 * @returns True if markdown
 */
export function isMarkdownPath(path: string): boolean {
  return path.toLowerCase().endsWith('.md');
}

/**
 * Check if a path is a base file (.base extension)
 * @param path - File path
 * @returns True if base file
 */
export function isBasePath(path: string): boolean {
  return path.toLowerCase().endsWith('.base');
}

/**
 * Check if a path is an Obsidian special file (markdown, base, canvas)
 * These files are handled by dedicated namespaces and should be excluded from the files namespace
 * @param path - File path
 * @returns True if it's a special Obsidian file
 */
export function isObsidianSpecialPath(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.endsWith('.md') || lower.endsWith('.base') || lower.endsWith('.canvas');
}

/**
 * Normalize a file path (without adding .md extension)
 * @param path - Path to normalize
 * @returns Normalized path
 */
export function normalizeFilePath(path: string): string {
  return path
    // Replace backslashes with forward slashes
    .replace(/\\/g, '/')
    // Remove duplicate slashes
    .replace(/\/+/g, '/')
    // Remove leading/trailing slashes
    .replace(/^\/+|\/+$/g, '');
}

/**
 * Get filename from path (with extension)
 * @param path - File path
 * @returns Filename
 */
export function getFilename(path: string): string {
  const lastSlash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return lastSlash === -1 ? path : path.substring(lastSlash + 1);
}

/**
 * Get filename without extension
 * @param path - File path
 * @returns Filename without extension
 */
export function getFilenameWithoutExtension(path: string): string {
  const filename = getFilename(path);
  const lastDot = filename.lastIndexOf('.');
  return lastDot === -1 ? filename : filename.substring(0, lastDot);
}

/**
 * Get the file type category
 * @param extension - File extension (without dot)
 * @returns File type category
 */
export function getFileType(
  extension: string
): 'image' | 'audio' | 'video' | 'document' | 'text' | 'other' {
  const ext = extension.toLowerCase();

  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (AUDIO_EXTENSIONS.has(ext)) return 'audio';
  if (VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (TEXT_EXTENSIONS.has(ext)) return 'text';
  if (ext === 'pdf') return 'document';

  return 'other';
}

/**
 * Find matches of a term in text
 * @param text - Text to search in
 * @param term - Term to search for
 * @param caseSensitive - Whether to use case-sensitive matching
 * @returns Array of match locations
 */
export function findFileMatches(
  text: string,
  term: string,
  caseSensitive: boolean
): Array<{ text: string; start: number; end: number }> {
  // Empty term matches everything but we don't want to return individual matches
  if (!term) {
    return [];
  }

  const matches: Array<{ text: string; start: number; end: number }> = [];

  const searchText = caseSensitive ? text : text.toLowerCase();
  const searchTerm = caseSensitive ? term : term.toLowerCase();

  let pos = 0;
  while (true) {
    const index = searchText.indexOf(searchTerm, pos);
    if (index === -1) break;

    matches.push({
      text: text.substring(index, index + term.length),
      start: index,
      end: index + term.length,
    });

    pos = index + 1;
  }

  return matches;
}

