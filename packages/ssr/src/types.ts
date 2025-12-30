/**
 * Options for rendering content
 */
export interface RenderOptions {
  /**
   * Path of the source file (useful for resolving wikilinks and relative paths)
   */
  sourcePath?: string;

  /**
   * Additional context for rendering
   */
  context?: Record<string, unknown>;

  /**
   * Whether to extract frontmatter from the content
   * @default true
   */
  extractFrontmatter?: boolean;
}

/**
 * Metadata extracted during rendering
 */
export interface RenderMetadata {
  /**
   * Frontmatter extracted from the content (if present)
   */
  frontmatter?: Record<string, unknown>;

  /**
   * Render time in milliseconds
   */
  renderTime?: number;

  /**
   * Links found in the content (wikilinks, markdown links, etc.)
   */
  links?: string[];

  /**
   * Whether frontmatter was present in the original content
   */
  hasFrontmatter?: boolean;
}

/**
 * Result of rendering content
 */
export interface RenderResult {
  /**
   * The rendered content
   */
  content: string;

  /**
   * Metadata from the rendering process
   */
  metadata: RenderMetadata;
}

/**
 * Interface that all renderers must implement.
 * Provides a unified API for content rendering.
 */
export interface IRenderer {
  /**
   * Render content asynchronously
   * @param content - The raw content to render
   * @param options - Rendering options
   * @returns Promise resolving to the render result
   */
  render(content: string, options?: RenderOptions): Promise<RenderResult>;

  /**
   * Render content synchronously
   * @param content - The raw content to render
   * @param options - Rendering options
   * @returns The render result
   */
  renderSync(content: string, options?: RenderOptions): RenderResult;
}

// ============================================
// ServerSideRenderer Types
// ============================================

/**
 * Result of resolving a WikiLink
 */
export interface ResolvedLink {
  /** The href for the link (URL or path) */
  href: string;
  /** Whether the linked note/file exists */
  exists: boolean;
  /** Optional title for the link */
  title?: string;
  /** CSS classes to add to the link */
  className?: string;
}

/**
 * Result of resolving an embedded WikiLink
 */
export interface ResolvedEmbed {
  /** Type of embedded content */
  type: 'image' | 'audio' | 'video' | 'note' | 'pdf' | 'unknown';
  /** Source URL or path */
  src: string;
  /** Whether the embedded file exists */
  exists: boolean;
  /** For note embeds: the rendered HTML content */
  content?: string;
  /** Alt text for images */
  alt?: string;
  /** Optional title */
  title?: string;
  /** Width (for images/videos) */
  width?: number;
  /** Height (for images/videos) */
  height?: number;
}

/**
 * Function to resolve WikiLinks to their final URLs
 */
export type LinkResolver = (
  link: string,
  sourcePath?: string
) => ResolvedLink | null;

/**
 * Function to resolve embedded WikiLinks
 */
export type EmbedResolver = (
  embed: string,
  sourcePath?: string
) => ResolvedEmbed | null;

/**
 * Options for the ServerSideRenderer
 */
export interface ServerSideRendererOptions {
  /**
   * Function to resolve WikiLinks
   * If not provided, links are rendered as-is without resolution
   */
  linkResolver?: LinkResolver;

  /**
   * Function to resolve embedded content
   * If not provided, embeds are rendered as-is without resolution
   */
  embedResolver?: EmbedResolver;

  /**
   * Whether to sanitize the output HTML
   * @default true
   */
  sanitize?: boolean;

  /**
   * Enable GitHub Flavored Markdown features
   * @default true
   */
  gfm?: boolean;

  /**
   * Base path for relative links
   */
  basePath?: string;

  /**
   * CSS class prefix for generated elements
   * @default 'obsidian'
   */
  classPrefix?: string;
}

/**
 * Callout type configuration
 */
export interface CalloutConfig {
  /** Icon to display (e.g., 'info', 'warning') */
  icon?: string;
  /** Default title if none provided */
  defaultTitle?: string;
  /** CSS class for styling */
  className?: string;
}

/**
 * Resolver configuration for automatic setup
 */
export interface ResolverConfig {
  /** Function to resolve WikiLinks */
  linkResolver?: LinkResolver;
  /** Function to resolve embedded content */
  embedResolver?: EmbedResolver;
}

/**
 * Interface for renderers that can be configured after construction.
 * Used by createCave to automatically set up resolvers.
 */
export interface IConfigurableRenderer extends IRenderer {
  /**
   * Configure the renderer with resolvers.
   * Called automatically by createCave when a file system is provided.
   */
  configure(config: ResolverConfig): void;

  /**
   * Check if the renderer has been configured
   */
  readonly isConfigured: boolean;
}

