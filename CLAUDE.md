# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Petroglyph is a Markdown library for working with Personal Knowledge Management (PKM) systems. It is fully compatible with Obsidian and provides APIs for managing notes, files, bases, and canvases.

## Package Manager

This project uses **Bun** (version 1.3.5) as its package manager. Always use `bun` commands instead of npm/pnpm/yarn.

## Monorepo Structure

This is a Turborepo monorepo with the following workspace organization:

- `packages/core` - Core library with the main `createCave()` API and note/file/base/canvas management
- `packages/fs` - File system adapter (`LocalFileSystem`)
- `packages/renderer` - Markdown renderers (`RemarkRenderer`)
- `packages/vitest-config` - Shared Vitest configuration with coverage setup
- `packages/typescript-config` - Shared TypeScript configurations (base, nextjs, react-library)
- `packages/eslint-config` - Shared ESLint configuration

## Common Commands

### Testing
```bash
# Run all tests across packages
turbo run test

# Run project-level tests (from root)
bun test:projects

# Watch mode for project tests
bun test:projects:watch

# Run tests in a specific package
cd packages/core && bun test
```

### Building
```bash
# Build all packages
turbo run build

# Build a specific package
cd packages/core && bun run build

# Watch mode for development
cd packages/core && bun run dev
```

### Type Checking
```bash
turbo run check-types
```

### Linting
```bash
turbo run lint
```

### Coverage Reports
```bash
# View coverage reports
turbo run view-report
```

## Architecture

### Core Concepts

The library is built around a "Cave" abstraction (created via `createCave()`) that provides unified access to:
- **Notes** - Markdown files with frontmatter, supporting wikilinks, typed schemas (via Zod), and nearest-neighbor resolution
- **Files** - Non-markdown files (PDFs, images, etc.)
- **Bases** - Database-like structures specific to Obsidian
- **Canvases** - Visual canvases for organizing content

### Dependency Flow

```
@petroglyph/core (main library)
    ↓ depends on
@petroglyph/fs (file system adapter)
@petroglyph/renderer (rendering)
```

### Testing Strategy

- Uses Vitest with Istanbul coverage provider
- Root-level `vitest.config.ts` defines two test projects:
  - `packages/` - For package-level tests
  - `apps/` - For app-level tests (with jsdom environment)
- Shared config at `@petroglyph/vitest-config` enables coverage by default
- Coverage outputs to `coverage.json` files at package level
- Turbo task `transit` used as dependency for test tasks

### TypeScript Configuration

- All packages extend `@petroglyph/typescript-config/base.json`
- Standard pattern: `src/` → `dist/` compilation
- Package exports use conditional exports with types and default fields
- Types point to source files (`src/index.ts`) during development

### Package Development Pattern

Each package follows this structure:
```json
{
  "type": "module",
  "scripts": {
    "dev": "tsc --watch",
    "build": "tsc",
    "test": "vitest run"
  },
  "exports": {
    ".": {
      "types": "./src/index.ts",
      "default": "./dist/index.js"
    }
  }
}
```

## Key API Patterns

### Cave Initialization
```ts
import { createCave } from '@petroglyph/core';
import { LocalFileSystem } from '@petroglyph/fs';
import { RemarkRenderer } from '@petroglyph/renderer/remark';

// createCave is async - it builds an index for Obsidian-style resolution
const cave = await createCave({
  fileSystem: new LocalFileSystem('path-to-folder'),
  renderer: new RemarkRenderer(), // optional, auto-configures with fs
  autoRefresh: true // optional, auto-updates index on create/delete
});

// Without autoRefresh, call refresh() after adding/removing notes externally
await cave.refresh();
```

### Note Resolution
- Supports multiple ID formats: file paths, wikilinks (`[[note]]`), and plain names
- `nearest` option prevents duplicates by resolving relative to a reference note
- Typed notes use Zod schemas for frontmatter validation

### Rendering
- Rendering requires `@petroglyph/renderer` renderer
- Supports Obsidian-flavored Markdown (wikilinks, callouts, custom code blocks)
- Base views can be rendered with `cave.bases.render(base, 'view-name')`

## Important Notes

- The project appears to be in early development (packages have minimal/empty implementations)
- Fully compatible with Obsidian's markdown extensions and file formats
- Uses Turborepo's `transit` task for managing build dependencies
- All packages use TypeScript with strict configuration
