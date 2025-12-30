import { defineConfig } from 'bunup';

export default defineConfig({
  entry: ['src/index.ts', 'src/yaml.ts', 'src/frontmatter.ts', 'src/markdown.ts', 'src/file.ts', 'src/path.ts'],
  outDir: 'dist',
  sourceBase: 'src',
  dts: {
    entry: ['src/index.ts', 'src/yaml.ts', 'src/frontmatter.ts', 'src/markdown.ts', 'src/file.ts', 'src/path.ts'],
  },
  format: 'esm',
  minify: false,
  sourcemap: true,
  splitting: false,
});

