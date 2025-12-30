import { defineConfig } from 'bunup';

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/adapters/file-system.ts',
    'src/adapters/virtual-file-system.ts',
  ],
  outDir: 'dist',
  sourceBase: 'src',
  dts: {
    entry: ['src/index.ts', 'src/adapters/file-system.ts', 'src/adapters/virtual-file-system.ts'],
  },
  format: 'esm',
  minify: false,
  sourcemap: true,
  splitting: false,
});

