
import { bootstrap, registerAdapter } from '@petroglyph/augury-core';
import { createTVAdapter, type TVAdapterData } from '@petroglyph/augury-tv';

import type { CliContext } from '../../cli/context';

type TvDiscoverParams = {
  watch?: boolean;
}

export function runTvDiscover(
  { env }: CliContext,
  params: TvDiscoverParams
) {
  registerAdapter<TVAdapterData>(
    {
      cacheDir: env.CACHE_DIR,
      caveDir: env.CAVE_DIR,
      storage: {
        feedFolder: env.FEEDS_FOLDER,
        staticFolder: env.STATIC_FOLDER,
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
    },
    createTVAdapter({
      language: env.LANGUAGE,
      tmdb: {
        apiKey: env.TMDB_API_KEY,
      },
      watchmode: {
        apiKey: env.WATCHMODE_API_KEY,
      },
    })
  );

  bootstrap()
    .then(() => {
      console.log('Augury initialized');
    })
    .catch((error) => {
      console.error('Error initializing Augury', error);
    });
}
