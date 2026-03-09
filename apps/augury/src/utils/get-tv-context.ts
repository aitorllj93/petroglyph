import { createContext } from "@petroglyph/augury-core";
import type { TVAdapterData } from "@petroglyph/augury-tv";

import type { CliContext } from "../../cli/context";

export function getTvConfig({
  env,
}: CliContext) {
  return {
    language: env.LANGUAGE,
    tmdb: {
      apiKey: env.TMDB_API_KEY,
    },
    watchmode: {
      apiKey: env.WATCHMODE_API_KEY,
    },
  };
}

export function getTvContext({
  env,
  verbose,
}: CliContext) {
  return createContext<TVAdapterData>('augury-tv', {
    cacheDir: env.CACHE_DIR,
    fileSystemOptions: {
      ignore: env.CAVE_DIR_IGNORE?.split(',')
    },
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
    logger: {
      verbose,
    }
  })
}
