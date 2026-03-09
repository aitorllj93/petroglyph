
import { Command } from "commander";

import type { CliContext } from "../../context";

import { runTvAdd } from '../../../src/commands/add';

export function createTvAddMovieCommand(ctx: CliContext) {
  return new Command("add-movie")
    .description("Add tv shows and movies")
    .argument("<tmdbId>", "The tmdbId to add")
    .action(async (tmdbIdStr) => {
      const tmdbId = Number.parseInt(tmdbIdStr);
      await runTvAdd(ctx, {
        tmdbId,
        contentType: 'movies',
      });
    });
}

export function createTvAddShowCommand(ctx: CliContext) {
  return new Command("add-show")
    .description("Add tv shows and movies")
    .argument("<tmdbId>", "The tmdbId to add")
    .action(async (tmdbIdStr) => {
      const tmdbId = Number.parseInt(tmdbIdStr);
      await runTvAdd(ctx, {
        tmdbId,
        contentType: 'tv_shows',
      });
    });
}
