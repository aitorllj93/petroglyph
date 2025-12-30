import type { CaveOptions, ICave, INotesNamespace } from './types';
import { NotesNamespace } from './namespaces';

/**
 * Internal Cave implementation
 */
class Cave implements ICave {
  readonly notes: INotesNamespace;

  constructor(options: CaveOptions) {
    this.notes = new NotesNamespace(options.fileSystem, options.renderer);
  }
}

/**
 * Create a new Cave instance for working with a PKM folder
 *
 * @param options - Configuration options
 * @returns A Cave instance with notes, files, bases, and canvases namespaces
 *
 * @example
 * ```ts
 * import { createCave } from '@petroglyph/core';
 * import { FileSystemAdapter } from '@petroglyph/fs';
 *
 * const cave = createCave({
 *   fileSystem: new FileSystemAdapter('path-to-your-folder')
 * });
 *
 * const notes = await cave.notes.listAll();
 * ```
 */
export function createCave(options: CaveOptions): ICave {
  return new Cave(options);
}

