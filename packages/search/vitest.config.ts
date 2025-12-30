import { defineConfig } from 'vitest/config';
import { sharedConfig } from '@petroglyph/vitest-config';

export default defineConfig({
  ...sharedConfig,
  test: {
    ...sharedConfig.test,
    // Package-specific overrides if needed
  }
});

