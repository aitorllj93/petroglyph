import 'varlock/auto-load';
import { ENV } from 'varlock/env';

import { createCave, Note } from '@petroglyph/core';
import { LocalFileSystem } from '@petroglyph/fs/local';
import { RemarkRenderer } from '@petroglyph/renderer/remark';
import { BM25SearchEngine } from '@petroglyph/search/bm25';
import { BaseViewExecutor } from '@petroglyph/bases/view-executor';

const CAVE_DIR = ENV.CAVE_DIR;

if (!CAVE_DIR) {
  throw new Error('CAVE_DIR is not set');
}

const cave = await createCave({
  fileSystem: new LocalFileSystem(CAVE_DIR, {
    ignore: [
      '_/**',
      '.git/**',
      '.obsidian/**'
    ],
  }),
  renderer: new RemarkRenderer(),
  searchEngine: new BM25SearchEngine(),
  viewExecutor: new BaseViewExecutor()
});

const note = await cave.notes.get('5 plugins para potenciar los mapas mentales en Obsidian Canvas - XDA');
console.log(note);

// const base = await cave.bases.get('Kanban');

// const viewResult = await cave.bases.executeView<{
//   label: string;
//   items: Note[];
// }>(base, 'Hoy');

// if (viewResult.items.length > 0) {
//   for (const item of viewResult.items) {
//     console.log(`${item.label}:`);
//     for (const note of item.items) {
//       console.log(`  ${note.name}: ${note.frontmatter.status}`);
//     }
//   }
// }
