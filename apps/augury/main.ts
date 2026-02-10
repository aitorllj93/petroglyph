import 'varlock/auto-load';
import { ENV } from 'varlock/env';
import z from 'zod';

import { bootstrap, registerAdapter } from '@petroglyph/augury-core';
import createTVAdapter, { type TVAdapterData } from '@petroglyph/augury-tv';
import { MovieSchema, TVSeriesSchema } from '@segha/catalog/es';

registerAdapter<TVAdapterData>({
  caveDir: ENV.CAVE_DIR,
  storage: {
    feedFolder: ENV.FEEDS_FOLDER,
    staticFolder: ENV.STATIC_FOLDER,
    schema: z.union([MovieSchema, TVSeriesSchema]),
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
}, createTVAdapter({
  language: ENV.LANGUAGE,
  tmdb: {
    apiKey: ENV.TMDB_API_KEY,
  },
  watchmode: {
    apiKey: ENV.WATCHMODE_API_KEY,
  },
}));

bootstrap()
  .then(() => {
    console.log('Augury initialized');
  })
  .catch((error) => {
    console.error('Error initializing Augury', error);
  });
