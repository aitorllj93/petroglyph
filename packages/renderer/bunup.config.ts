import { defineConfig } from 'bunup';

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/renderers/remark-renderer.ts',
    'src/renderers/raw-content-renderer.ts',
  ],
  outDir: 'dist',
  sourceBase: 'src',
  dts: {
    entry: ['src/index.ts', 'src/renderers/remark-renderer.ts', 'src/renderers/raw-content-renderer.ts'],
  },
  format: 'esm',
  minify: false,
  sourcemap: true,
  splitting: false,
});

