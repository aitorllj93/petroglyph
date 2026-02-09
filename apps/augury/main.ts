import 'varlock/auto-load';
import { ENV } from 'varlock/env';

import { registerAdapter } from '@petroglyph/augury-core';
import createTVAdapter, { type TVAdapterData } from '@petroglyph/augury-tv';

registerAdapter<TVAdapterData>({
  caveDir: ENV.CAVE_DIR,
  storage: {
    feedFolder: 'augury/feeds/tv',
    staticFolder: 'augury/static',
    discriminator: {
      or: [
        {
          frontmatter: {
            format: "[[Películas]]",
          }
        },
      ]
    },
  },
}, createTVAdapter({
  language: 'en-US',
  tmdb: {
    apiKey: ENV.TMDB_API_KEY,
  },
  watchmode: {
    apiKey: ENV.WATCHMODE_API_KEY,
  },
}));
