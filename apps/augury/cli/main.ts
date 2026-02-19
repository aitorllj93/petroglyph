#!/usr/bin/env node
import 'varlock/auto-load';
import { ENV } from 'varlock/env';

import { Command } from "commander";

import { description, name, version } from '../package.json'

import { createTvCommand } from './commands/tv';
import { CliContext } from './context';

function isCommanderError(e: unknown): e is { code: string; message: string } {
  return !!e && typeof e === "object" && "code" in e && "message" in e;
}

async function main() {
  const program = new Command();

  program
    .name(name)
    .description(description)
    .version(version)
    .option("-v, --verbose", "Verbose logging", false);

    const ctx: CliContext = {
      cwd: process.cwd(),
      env: ENV,
    };

    program.hook("preAction", (thisCommand) => {
      const opts = thisCommand.opts();

      if (opts.verbose) {
        ctx.verbose = true;
        console.log("🟢 Verbose mode enabled");
      }
    });

    program
      .addCommand(createTvCommand(ctx))
      .configureHelp({ sortSubcommands: true });

    await program.parseAsync(process.argv);
}



main().catch((err) => {
  console.error("❌ Fatal error:");
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
