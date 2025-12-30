import 'varlock/auto-load';
import { ENV } from 'varlock/env';

import { FileSystemAdapter } from '@petroglyph/fs';
import { createCave } from '@petroglyph/core';
import { ServerSideRenderer } from '@petroglyph/ssr';

const CAVE_DIR = ENV.CAVE_DIR;

if (!CAVE_DIR) {
  throw new Error('CAVE_DIR is not set');
}

// ✨ Just pass the ServerSideRenderer - it auto-configures with the file system!
// WikiLinks and embeds will resolve automatically using Obsidian-style nearest resolution.
const cave = await createCave({
  fileSystem: new FileSystemAdapter(CAVE_DIR),
  renderer: new ServerSideRenderer()
});

const notes = await cave.notes.search('Del principio de los tiempos');

// Each note now has metadata extracted automatically
const firstNote = notes[0]!;

const { content, metadata } = await cave.notes.render(firstNote);

console.log(content);
