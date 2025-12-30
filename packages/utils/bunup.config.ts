import { defineConfig } from 'bunup';

export default defineConfig({
  entry: ['src/index.ts', 'src/yaml.ts', 'src/frontmatter.ts', 'src/markdown.ts'],
  outDir: 'dist',
  sourceBase: 'src',
  dts: {
    entry: ['src/index.ts', 'src/yaml.ts', 'src/frontmatter.ts', 'src/markdown.ts'],
  },
  format: 'esm',
  minify: false,
  sourcemap: true,
  splitting: false,
});

