
import { Command } from "commander";

import type { CliContext } from "../../context";

import { runTvDiscover } from '../../../src/commands/discover';

type FeedOpts = {
  watch?: boolean;
}

export function createTvDiscoverCommand(ctx: CliContext) {
  return new Command("discover")
    .description("Discover trending TV shows and movies")
    .option("-w, --watch", "Watch mode", false)
    .action(async (opts: FeedOpts) => {
      await runTvDiscover(ctx, opts);
    });
}
