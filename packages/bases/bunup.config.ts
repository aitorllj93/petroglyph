import { defineConfig } from 'bunup';

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/view-executor.ts',
  ],
  outDir: 'dist',
  sourceBase: 'src',
  dts: {
    entry: ['src/index.ts', 'src/view-executor.ts'],
  },
  format: 'esm',
  minify: false,
  sourcemap: true,
  splitting: false,
});

