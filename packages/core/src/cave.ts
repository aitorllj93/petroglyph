import type { IFileSystemAdapter } from '@petroglyph/fs';
import type { IConfigurableRenderer, ResolvedLink, ResolvedEmbed } from '@petroglyph/ssr';
import type { CaveOptions, ICave, INotesNamespace } from './types';
import { NotesNamespace, NoteChangeCallback } from './namespaces';
import { NoteIndex, parseFrontmatter } from './utils';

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
 * Maximum depth for recursive embed resolution to prevent infinite loops
 */
const MAX_EMBED_DEPTH = 5;

/**
 * Create resolvers that use the NoteIndex for Obsidian-style resolution
 *
 * This provides:
 * - Case-insensitive name matching
 * - Nearest neighbor resolution when multiple notes share the same name
 * - Fast synchronous lookups using the pre-built index
 * - Async embed resolution with recursive rendering support
 */
function createResolvers(
  index: NoteIndex,
  fs: IFileSystemAdapter,
  renderer?: IConfigurableRenderer
) {
  /**
   * Link resolver - resolves WikiLinks to actual file paths
   * Uses Obsidian-style nearest neighbor resolution
   */
  const linkResolver = (link: string, sourcePath?: string): ResolvedLink => {
    const resolvedPath = index.resolve(link, sourcePath);

    if (resolvedPath) {
      return {
        href: resolvedPath,
        exists: true,
      };
    }

    // Note not found - return as unresolved
    const fallbackPath = link.endsWith('.md') ? link : `${link}.md`;
    return {
      href: fallbackPath,
      exists: false,
    };
  };

  /**
   * Track current embed depth to prevent infinite recursion
   */
  const embedDepthMap = new Map<string, number>();

  /**
   * Embed resolver - resolves embedded content (async)
   * For note embeds, reads and renders the embedded note content
   * For other files (images, etc.), returns the path
   */
  const embedResolver = async (
    embed: string,
    sourcePath?: string
  ): Promise<ResolvedEmbed | null> => {
    const type = getFileType(embed);

    // For notes, use the index for Obsidian-style resolution and render content
    if (type === 'note') {
      const resolvedPath = index.resolve(embed, sourcePath);

      if (resolvedPath) {
        // Check embed depth to prevent infinite recursion
        const currentDepth = embedDepthMap.get(resolvedPath) ?? 0;
        if (currentDepth >= MAX_EMBED_DEPTH) {
          return {
            type: 'note',
            src: resolvedPath,
            exists: true,
            alt: embed,
            content: `<p class="obsidian-embed-error">Embed depth limit exceeded for: ${embed}</p>`,
          };
        }

        // Read and render the embedded note if renderer is available
        if (renderer) {
          try {
            // Track depth for this path
            embedDepthMap.set(resolvedPath, currentDepth + 1);

            const rawContent = await fs.readTextFile(resolvedPath);
            const { content: noteContent } = parseFrontmatter(rawContent);

            // Render the embedded note content
            const rendered = await renderer.render(noteContent, {
              sourcePath: resolvedPath,
              extractFrontmatter: false, // Already extracted
            });

            // Clean up depth tracking
            embedDepthMap.set(resolvedPath, currentDepth);

            return {
              type: 'note',
              src: resolvedPath,
              exists: true,
              alt: embed,
              content: rendered.content,
            };
          } catch {
            // If reading/rendering fails, return without content
            embedDepthMap.delete(resolvedPath);
            return {
              type: 'note',
              src: resolvedPath,
              exists: true,
              alt: embed,
            };
          }
        }

        // No renderer - just return the path
        return {
          type: 'note',
          src: resolvedPath,
          exists: true,
          alt: embed,
        };
      }

      // Note not found
      const fallbackPath = embed.endsWith('.md') ? embed : `${embed}.md`;
      return {
        type: 'note',
        src: fallbackPath,
        exists: false,
        alt: embed,
      };
    }

    // For non-note files (images, audio, video, pdf), check direct path
    // These files are typically referenced by their exact path
    return {
      type,
      src: embed,
      exists: true, // Assume exists for now; could enhance later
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
  private readonly fs: IFileSystemAdapter;
  private readonly renderer?: IConfigurableRenderer;
  private index: NoteIndex;
  private readonly autoRefresh: boolean;

  constructor(
    options: CaveOptions,
    index: NoteIndex
  ) {
    this.fs = options.fileSystem;
    this.index = index;
    this.autoRefresh = options.autoRefresh ?? false;

    // Auto-configure renderer with the resolvers
    if (options.renderer && isConfigurableRenderer(options.renderer)) {
      if (!options.renderer.isConfigured) {
        const resolvers = createResolvers(index, this.fs, options.renderer);
        options.renderer.configure(resolvers);
      }
      this.renderer = options.renderer;
    }

    // Create the callback for auto-refresh if enabled
    const onNoteChange: NoteChangeCallback | undefined = this.autoRefresh
      ? (action, path) => {
          if (action === 'create') {
            this.index.addPath(path);
          } else if (action === 'delete') {
            this.index.removePath(path);
          }
        }
      : undefined;

    this.notes = new NotesNamespace(options.fileSystem, options.renderer, onNoteChange);
  }

  /**
   * Refresh the internal note index.
   * Call this after adding/removing notes outside of the Cave API.
   */
  async refresh(): Promise<void> {
    this.index = await NoteIndex.build(this.fs);

    // Re-configure the renderer with the new index
    if (this.renderer) {
      const resolvers = createResolvers(this.index, this.fs, this.renderer);
      this.renderer.configure(resolvers);
    }
  }
}

/**
 * Create a new Cave instance for working with a PKM folder
 *
 * @param options - Configuration options
 * @returns A Promise that resolves to a Cave instance with notes, files, bases, and canvases namespaces
 *
 * @example
 * ```ts
 * import { createCave } from '@petroglyph/core';
 * import { FileSystemAdapter } from '@petroglyph/fs';
 * import { ServerSideRenderer } from '@petroglyph/ssr';
 *
 * // Create cave - builds note index for fast Obsidian-style resolution
 * const cave = await createCave({
 *   fileSystem: new FileSystemAdapter('path-to-your-folder'),
 *   renderer: new ServerSideRenderer()
 * });
 *
 * // WikiLinks like [[My Note]] resolve using nearest neighbor logic!
 * const note = await cave.notes.get('[[My Note]]');
 * const rendered = await cave.notes.render(note);
 *
 * // After adding notes externally, refresh the index
 * await cave.refresh();
 *
 * // Or enable autoRefresh to update index automatically
 * const caveWithAutoRefresh = await createCave({
 *   fileSystem: new FileSystemAdapter('path-to-your-folder'),
 *   autoRefresh: true // Index updates on cave.notes.create() and cave.notes.delete()
 * });
 * ```
 */
export async function createCave(options: CaveOptions): Promise<ICave> {
  // Build the note index for fast Obsidian-style resolution
  const index = await NoteIndex.build(options.fileSystem);

  return new Cave(options, index);
}
