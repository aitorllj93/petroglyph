// Types
export type {
  RenderOptions,
  RenderMetadata,
  RenderResult,
  IRenderer,
  // ServerSideRenderer types
  ResolvedLink,
  ResolvedEmbed,
  LinkResolver,
  EmbedResolver,
  ServerSideRendererOptions,
  CalloutConfig,
  ResolverConfig,
  IConfigurableRenderer,
} from './types';

// Errors
export {
  RenderError,
  InvalidContentError,
  FrontmatterParseError,
  InvalidOptionsError,
} from './errors';

// Renderers
export { RawContentRenderer } from './renderers/raw-content-renderer';
export type { RawContentRendererOptions } from './renderers/raw-content-renderer';

export { ServerSideRenderer } from './renderers/server-side-renderer';

// Plugins
export {
  remarkWikilink,
  remarkEmbed,
  remarkCallout,
  remarkHighlight,
} from './plugins';
export type {
  RemarkWikilinkOptions,
  RemarkEmbedOptions,
  RemarkCalloutOptions,
  CalloutTypeConfig,
  RemarkHighlightOptions,
} from './plugins';

