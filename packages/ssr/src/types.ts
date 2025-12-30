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

