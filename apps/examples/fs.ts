import 'varlock/auto-load';
import { ENV } from 'varlock/env';

import { FileSystemAdapter } from '@petroglyph/fs';
import { createCave } from '@petroglyph/core';
import { ServerSideRenderer } from '@petroglyph/ssr';
import { BM25SearchEngine } from '@petroglyph/search';

const CAVE_DIR = ENV.CAVE_DIR;

if (!CAVE_DIR) {
  throw new Error('CAVE_DIR is not set');
}

// ✨ Just pass the ServerSideRenderer - it auto-configures with the file system!
// WikiLinks and embeds will resolve automatically using Obsidian-style nearest resolution.
const cave = await createCave({
  fileSystem: new FileSystemAdapter(CAVE_DIR),
  renderer: new ServerSideRenderer(),
  searchEngine: new BM25SearchEngine()
});

const notes = await cave.notes.search('5 plugins para potenciar los mapas mentales en Obsidian Canvas - XDA');


// Each note now has metadata extracted automatically
const firstNote = notes[1]!;

const { content, metadata } = await cave.notes.render(firstNote);

