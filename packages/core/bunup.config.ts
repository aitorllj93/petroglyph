import { defineConfig } from 'bunup';

export default defineConfig({
  entry: ['src/index.ts'],
  outDir: 'dist',
  dts: true,
  format: 'esm',
  minify: false,
  sourcemap: true,
});

