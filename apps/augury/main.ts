import { registerAdapter, type AdapterConfig } from '@petroglyph/augury-core';
import createTVAdapter, { type TVAdapterConfig, type TVAdapterData } from '@petroglyph/augury-tv';


const TV_ADAPTER_CONFIG: AdapterConfig = {
  storage: {
    feedFolder: 'augury/feeds',
    staticFolder: 'augury/static',
    discriminator: {
      or: [
        {
          frontmatter: {
            type: 'movie',
          }
        }
      ]
    },
  },
}

const TV_ADAPTER_OPTIONS: TVAdapterConfig = {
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
            format: "[[Películas]]",
          }
        },
        {
          frontmatter: {
            format: "[[Series]]",
          }
        }
      ]
    },
  },
}, createTVAdapter(TV_ADAPTER_OPTIONS));
