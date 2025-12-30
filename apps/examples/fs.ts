import 'varlock/auto-load';
import { ENV } from 'varlock/env';

import { createCave } from '@petroglyph/core';

import { LocalFileSystem } from '@petroglyph/fs/local';
import { RemarkRenderer } from '@petroglyph/renderer/remark';
import { BM25SearchEngine } from '@petroglyph/search/bm25';

const CAVE_DIR = ENV.CAVE_DIR;

if (!CAVE_DIR) {
  throw new Error('CAVE_DIR is not set');
}

// ✨ Just pass the RemarkRenderer - it auto-configures with the file system!
// WikiLinks and embeds will resolve automatically using Obsidian-style nearest resolution.
const cave = await createCave({
  fileSystem: new LocalFileSystem(CAVE_DIR),
  renderer: new RemarkRenderer(),
  searchEngine: new BM25SearchEngine()
});

const notes = await cave.notes.search('5 plugins para potenciar los mapas mentales en Obsidian Canvas - XDA');


// Each note now has metadata extracted automatically
const firstNote = notes[1]!;

const { content, metadata } = await cave.notes.render(firstNote);

console.log(content);
