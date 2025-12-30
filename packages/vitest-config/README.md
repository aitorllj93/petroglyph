# @petroglyph/vitest-config

Shared Vitest configuration for Petroglyph packages with coverage setup.

## Installation

```bash
bun add -D @petroglyph/vitest-config
# or
npm install -D @petroglyph/vitest-config
# or
pnpm add -D @petroglyph/vitest-config
```

## Usage

### Base Config

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import { baseConfig } from '@petroglyph/vitest-config/base';

export default defineConfig({
  ...baseConfig,
  // Your custom config
});
```

### UI Config

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import { uiConfig } from '@petroglyph/vitest-config/ui';

export default defineConfig({
  ...uiConfig,
  // Your custom config
});
```

## Features

- Pre-configured Istanbul coverage provider
- Coverage thresholds
- JSON coverage output
- Shared test utilities

## Exports

- `@petroglyph/vitest-config` - Main exports
- `@petroglyph/vitest-config/base` - Base configuration
- `@petroglyph/vitest-config/ui` - UI configuration with jsdom

## License

MIT

