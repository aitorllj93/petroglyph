import 'varlock/auto-load';
import { ENV } from 'varlock/env';
import { z } from 'zod';

import { createCave } from '@petroglyph/core';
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
      '_/**'
    ],
  }),
  renderer: new RemarkRenderer(),
  searchEngine: new BM25SearchEngine(),
  viewExecutor: new BaseViewExecutor()
});

const articleSchema = z.object({
  type: z.literal('[[Fuentes]]'),
  format: z.literal('[[Artículos]]'),
  status: z.union([
    z.literal('Pendiente')
  ]),
  title: z.string(),
  author: z.string().array(),
  areas: z.string().array(),
  banner: z.string(),
  url: z.string(),
  published: z.string().transform(str => new Date(str)),
  created: z.string().transform(str => new Date(str)),
});

const notes = await cave.notes.typed(articleSchema).search('5 plugins para potenciar los mapas mentales en Obsidian Canvas - XDA');

const firstResult = notes.items[1]!;

console.log(firstResult.note.frontmatter)

const { content, metadata } = await cave.notes.render(firstResult.note);

const base = await cave.bases.get('Inventario');

const viewResult = await cave.bases.executeView(base, 'Personas');

console.log(viewResult);

const allCanvases = await cave.canvases.listAll();

console.log(allCanvases.items[0]);

// console.log(content);
