import type { IFileSystemAdapter } from '@petroglyph/fs';
import type { IConfigurableRenderer, ResolvedLink, ResolvedEmbed } from '@petroglyph/ssr';
import type { CaveOptions, ICave, INotesNamespace } from './types';
import { NotesNamespace } from './namespaces';

/**
 * Check if a renderer is configurable (has the configure method)
 */
function isConfigurableRenderer(renderer: unknown): renderer is IConfigurableRenderer {
  return (
    renderer !== null &&
    typeof renderer === 'object' &&
    'configure' in renderer &&
    typeof (renderer as IConfigurableRenderer).configure === 'function'
  );
}

/**
 * Determine file type from extension
 */
function getFileType(path: string): ResolvedEmbed['type'] {
  const ext = path.split('.').pop()?.toLowerCase();

  const imageExtensions = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'];
  const audioExtensions = ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac'];
  const videoExtensions = ['mp4', 'webm', 'ogv', 'mov', 'mkv', 'avi'];
  const pdfExtensions = ['pdf'];

  if (ext && imageExtensions.includes(ext)) return 'image';
  if (ext && audioExtensions.includes(ext)) return 'audio';
  if (ext && videoExtensions.includes(ext)) return 'video';
  if (ext && pdfExtensions.includes(ext)) return 'pdf';

  return 'note';
}

/**
 * Create resolvers that use the file system to resolve links and embeds
 */
function createResolvers(fs: IFileSystemAdapter) {
  // Cache for file existence checks to avoid repeated async calls
  const existsCache = new Map<string, boolean>();

  /**
   * Check if a file exists (with caching)
   */
  const checkExists = async (path: string): Promise<boolean> => {
    if (existsCache.has(path)) {
      return existsCache.get(path)!;
    }
    try {
      const exists = await fs.exists(path);
      existsCache.set(path, exists);
      return exists;
    } catch {
      existsCache.set(path, false);
      return false;
    }
  };

  /**
   * Find a note by name (searches recursively)
   */
  const findNote = async (name: string, basePath: string = ''): Promise<string | null> => {
    // Try direct path first
    const directPath = name.endsWith('.md') ? name : `${name}.md`;
    if (await checkExists(directPath)) {
      return directPath;
    }

    // Search recursively for the note
    const searchDir = async (dir: string): Promise<string | null> => {
      try {
        const entries = await fs.listDir(dir || '.');
        for (const entry of entries) {
          if (entry.isDirectory) {
            const found = await searchDir(entry.path);
            if (found) return found;
          } else if (entry.isFile) {
            const entryName = entry.name.replace(/\.md$/, '');
            if (entryName.toLowerCase() === name.toLowerCase()) {
              return entry.path;
            }
          }
        }
      } catch {
        // Directory doesn't exist or can't be read
      }
      return null;
    };

    return searchDir(basePath);
  };

  /**
   * Link resolver - resolves WikiLinks to actual file paths
   */
  const linkResolver = (link: string, sourcePath?: string): ResolvedLink => {
    // For sync resolution, we do a simple path check
    // The actual existence check happens asynchronously in the background
    const targetPath = link.endsWith('.md') ? link : `${link}.md`;

    // Start async check and update cache (fire and forget)
    checkExists(targetPath).catch(() => {});

    // Check cache synchronously
    const exists = existsCache.get(targetPath) ?? false;

    return {
      href: targetPath,
      exists,
    };
  };

  /**
   * Embed resolver - resolves embedded content
   */
  const embedResolver = (embed: string, sourcePath?: string): ResolvedEmbed => {
    const type = getFileType(embed);
    const targetPath = type === 'note' && !embed.endsWith('.md')
      ? `${embed}.md`
      : embed;

    // Start async check
    checkExists(targetPath).catch(() => {});

    const exists = existsCache.get(targetPath) ?? false;

    return {
      type,
      src: targetPath,
      exists,
      alt: embed,
    };
  };

  return { linkResolver, embedResolver };
}

/**
 * Internal Cave implementation
 */
class Cave implements ICave {
  readonly notes: INotesNamespace;

  constructor(options: CaveOptions) {
    // Auto-configure renderer if it's configurable and not already configured
    if (options.renderer && isConfigurableRenderer(options.renderer)) {
      if (!options.renderer.isConfigured) {
        const resolvers = createResolvers(options.fileSystem);
        options.renderer.configure(resolvers);
      }
    }

    this.notes = new NotesNamespace(options.fileSystem, options.renderer);
  }
}

/**
 * Create a new Cave instance for working with a PKM folder
 *
 * @param options - Configuration options
 * @returns A Cave instance with notes, files, bases, and canvases namespaces
 *
 * @example
 * ```ts
 * import { createCave } from '@petroglyph/core';
 * import { FileSystemAdapter } from '@petroglyph/fs';
 * import { ServerSideRenderer } from '@petroglyph/ssr';
 *
 * // Simple usage - renderer auto-configures with file system
 * const cave = createCave({
 *   fileSystem: new FileSystemAdapter('path-to-your-folder'),
 *   renderer: new ServerSideRenderer()
 * });
 *
 * // Now WikiLinks and embeds resolve automatically!
 * const note = await cave.notes.get('[[My Note]]');
 * const rendered = await cave.notes.render(note);
 * ```
 */
export function createCave(options: CaveOptions): ICave {
  return new Cave(options);
}

