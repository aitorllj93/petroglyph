import 'varlock/auto-load';
import { ENV } from 'varlock/env';

import { FileSystemAdapter } from '@petroglyph/fs';
import { createCave } from '@petroglyph/core';

const CAVE_DIR = ENV.CAVE_DIR;

if (!CAVE_DIR) {
  throw new Error('CAVE_DIR is not set');
}

console.log(CAVE_DIR);

const cave = createCave({
  fileSystem: new FileSystemAdapter(CAVE_DIR)
});

const notes = await cave.notes.listAll();

console.log(notes.map((note) => note.name));

console.log(notes[0]);
