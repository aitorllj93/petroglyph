import type { IFileSystem } from '@petroglyph/fs';
import type { IConfigurableRenderer, ResolvedLink, ResolvedEmbed } from '@petroglyph/renderer';
import type { ISearchEngine } from '@petroglyph/search';
import type { CaveOptions, ICave, INotesNamespace, IFilesNamespace, IBasesNamespace, ICanvasesNamespace, ITreeNamespace, IGraphNamespace } from './types';
import { NotesNamespace, NoteChangeCallback, FilesNamespace, BasesNamespace, CanvasesNamespace, TreeNamespace, GraphNamespace } from './namespaces';
import { NoteIndex } from './utils';
import { parseFrontmatter } from '@petroglyph/utils/frontmatter';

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
  fs: IFileSystem,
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
  readonly files: IFilesNamespace;
  readonly bases: IBasesNamespace;
  readonly canvases: ICanvasesNamespace;
  readonly tree: ITreeNamespace;
  readonly graph: IGraphNamespace;
  private readonly fs: IFileSystem;
  private readonly renderer?: IConfigurableRenderer;
  private readonly searchEngine?: ISearchEngine;
  private index: NoteIndex;
  private readonly autoRefresh: boolean;
  private graphNamespace: GraphNamespace;

  constructor(
    options: CaveOptions,
    index: NoteIndex
  ) {
    this.fs = options.fileSystem;
    this.index = index;
    this.autoRefresh = options.autoRefresh ?? false;
    this.searchEngine = options.searchEngine;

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

    this.notes = new NotesNamespace(
      options.fileSystem,
      options.renderer,
      onNoteChange,
      options.searchEngine
    );

    // Create the files namespace
    this.files = new FilesNamespace(
      options.fileSystem,
      options.metadataExtractors
    );

    // Create the bases namespace
    this.bases = new BasesNamespace(
      options.fileSystem,
      this.notes,
      options.viewExecutor
    );

    // Create the canvases namespace
    this.canvases = new CanvasesNamespace(
      options.fileSystem
    );

    // Create the tree namespace
    this.tree = new TreeNamespace(
      options.fileSystem
    );

    // Create the graph namespace
    this.graphNamespace = new GraphNamespace(
      this.notes,
      this.index
    );
    this.graph = this.graphNamespace;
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

    // Update the graph namespace with the new index
    this.graphNamespace = new GraphNamespace(this.notes, this.index);
    (this as { graph: IGraphNamespace }).graph = this.graphNamespace;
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
 * import { LocalFileSystem } from '@petroglyph/fs';
 * import { RemarkRenderer } from '@petroglyph/renderer/remark';
 * import { BM25SearchEngine } from '@petroglyph/search';
 *
 * // Create cave - builds note index for fast Obsidian-style resolution
 * const cave = await createCave({
 *   fileSystem: new LocalFileSystem('path-to-your-folder'),
 *   renderer: new RemarkRenderer(),
 *   searchEngine: new BM25SearchEngine() // Optional: enables BM25 full-text search
 * });
 *
 * // WikiLinks like [[My Note]] resolve using nearest neighbor logic!
 * const note = await cave.notes.get('[[My Note]]');
 * const rendered = await cave.notes.render(note);
 *
 * // Search uses BM25 ranking when searchEngine is configured
 * const results = await cave.notes.search('machine learning');
 *
 * // After adding notes externally, refresh the index
 * await cave.refresh();
 *
 * // Or enable autoRefresh to update index automatically
 * const caveWithAutoRefresh = await createCave({
 *   fileSystem: new LocalFileSystem('path-to-your-folder'),
 *   autoRefresh: true // Index updates on cave.notes.create() and cave.notes.delete()
 * });
 * ```
 */
export async function createCave(options: CaveOptions): Promise<ICave> {
  // Build the note index for fast Obsidian-style resolution
  const index = await NoteIndex.build(options.fileSystem);

  // If a search engine is provided, index all notes
  if (options.searchEngine) {
    await indexAllNotes(options.fileSystem, options.searchEngine);
  }

  return new Cave(options, index);
}

/**
 * Index all markdown notes into the search engine
 */
async function indexAllNotes(
  fs: IFileSystem,
  searchEngine: ISearchEngine
): Promise<void> {
  const paths = await getAllMarkdownPaths(fs, '');

  for (const path of paths) {
    try {
      const rawContent = await fs.readTextFile(path);
      const { content } = parseFrontmatter(rawContent);

      // Extract note name for title
      const name = path.replace(/\.md$/, '').split('/').pop() ?? path;

      const boostedContent = `${(name + " ").repeat(3)} ${content}`;

      searchEngine.index({
        id: path,
        title: name,
        content: boostedContent,
      });
    } catch {
      // Skip files that can't be read
    }
  }
}

/**
 * Get all markdown file paths recursively
 */
async function getAllMarkdownPaths(
  fs: IFileSystem,
  dir: string
): Promise<string[]> {
  const paths: string[] = [];

  try {
    const entries = await fs.listDir(dir || '.');

    for (const entry of entries) {
      if (entry.isDirectory) {
        const subPaths = await getAllMarkdownPaths(fs, entry.path);
        paths.push(...subPaths);
      } else if (entry.path.endsWith('.md')) {
        paths.push(entry.path);
      }
    }
  } catch {
    // Return empty on error
  }

  return paths;
}
