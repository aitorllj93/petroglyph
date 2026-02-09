import { registerAdapter } from '@petroglyph/augury-core';
import createTVAdapter, { type TVAdapterConfig, type TVAdapterData } from '@petroglyph/augury-tv';

const TV_ADAPTER_CONFIG: TVAdapterConfig = {
  language: 'en-US',
  tmdb: {
    apiKey: ''
  },
  watchmode: {
    apiKey: ''
  },
}

registerAdapter<TVAdapterData>({
  storage: {
    feedFolder: 'augury/feeds',
    staticFolder: 'augury/static',
    discriminator: {
      or: [
        {
          frontmatter: {

          }
        }
      ]
    },
  },
}, createTVAdapter(TV_ADAPTER_CONFIG));
