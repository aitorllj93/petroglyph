// Types
export type {
  RenderOptions,
  RenderMetadata,
  RenderResult,
  IRenderer,
  // RemarkRenderer types
  ResolvedLink,
  ResolvedEmbed,
  LinkResolver,
  EmbedResolver,
  RemarkRendererOptions,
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

export { RemarkRenderer } from './renderers/remark-renderer';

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

