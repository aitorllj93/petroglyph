

import type { TypedEnvSchema } from 'varlock/env';

export type CliContext = {
  cwd: string;
  env: TypedEnvSchema;
  verbose?: boolean;
};
