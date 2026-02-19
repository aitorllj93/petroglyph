import { Command } from "commander";

import type { CliContext } from "../../context";

import { createTvDiscoverCommand } from "./discover";
import { createTvSearchCommand } from "./search";

export function createTvCommand(ctx: CliContext) {
  const tv = new Command("tv")
    .description("TV-related commands");

  tv.addCommand(createTvDiscoverCommand(ctx));
  tv.addCommand(createTvSearchCommand(ctx));

  return tv;
}
