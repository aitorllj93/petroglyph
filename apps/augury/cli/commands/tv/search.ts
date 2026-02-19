
import { Command } from "commander";

import type { CliContext } from "../../context";

import { runTvSearch } from '../../../src/commands/search';

type SearchOpts = {
  yes: boolean;
}

export function createTvSearchCommand(ctx: CliContext) {
  return new Command("search")
    .description("Search tv shows and movies")
    .argument("<term>", "The term to search")
    .option("-y, --yes", "Automatically add the first result to the vault.", false)
    .action(async (term, opts: SearchOpts) => {
      await runTvSearch(ctx, {
        term,
        addToVault: opts.yes,
      });
    });
}
