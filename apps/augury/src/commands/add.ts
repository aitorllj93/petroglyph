
import { createTvClient } from '@petroglyph/augury-tv';

import { CliContext } from "../../cli/context";
import { getTvConfig, getTvContext } from '../utils/get-tv-context';

type AddParams = {
  tmdbId: number;
  contentType: "tv_shows" | "movies";
}

export async function runTvAdd(
  ctx: CliContext,
  params: AddParams,
) {
  const config = getTvConfig(ctx);
  const context = await getTvContext(ctx);
  const client = await createTvClient(config, context);

  await client.add(params.tmdbId, params.contentType);
}
