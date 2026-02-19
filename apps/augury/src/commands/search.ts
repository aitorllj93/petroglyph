
import { createTvClient } from '@petroglyph/augury-tv';

import { CliContext } from "../../cli/context";
import { getTvConfig, getTvContext } from '../utils/get-tv-context';

type SearchParams = {
  term: string;
  addToVault?: boolean;
}

export async function runTvSearch(
  ctx: CliContext,
  params: SearchParams,
) {
  const config = getTvConfig(ctx);
  const context = await getTvContext(ctx);
  const client = await createTvClient(config, context);

  await client.search(params.term, params.addToVault);
}
