import { defineConfig } from 'bunup';

export default defineConfig({
  entry: ['src/index.ts', 'src/bm25-engine.ts'],
  outDir: 'dist',
  sourceBase: 'src',
  dts: {
    entry: ['src/index.ts', 'src/bm25-engine.ts'],
  },
  format: 'esm',
  minify: false,
  sourcemap: true,
  splitting: false,
});

