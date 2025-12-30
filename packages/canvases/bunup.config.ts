import { defineConfig } from 'bunup';

export default defineConfig({
  entry: [
    'src/index.ts',
  ],
  outDir: 'dist',
  sourceBase: 'src',
  dts: {
    entry: ['src/index.ts'],
  },
  format: 'esm',
  minify: false,
  sourcemap: true,
  splitting: false,
});

