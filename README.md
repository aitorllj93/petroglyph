# Petroglyph

A Markdown library for working with PKMs. Fully compatible with Obsidian.

## Getting Started

### Installation

```sh
pnpm add petroglyph
```

### Usage

```ts
import { LocalFileSystem } from '@petroglyph/fs';
import { createCave } from '@petroglyph/core';

// createCave is async - builds index for Obsidian-style resolution
const cave = await createCave({
  fileSystem: new LocalFileSystem('path-to-your-folder')
});
```

## Features

### List notes

```ts
const notes = await cave.notes.listAll();
```

### Get note by path or name

```ts
// noteId
const note = await cave.notes.get('Notes/my-note-1.md');

// wikilink
const note = await cave.notes.get('[[my-note-1]]');

// nearest (to prevent duplicates)
const note = await cave.notes.get('my-note-1', {
  nearest: 'current-note'
});

// typed notes

const bookSchema = z.object({
  type: z.literal('book'),
  title: z.string(),
  author: z.string(),
})

// only notes matching the schema will be retrieved
const note = await cave.notes.typed(bookSchema).get('my-note-1')
// note.frontmatter is now typed
```

### Search notes

```ts

const notes = await cave.notes.search('my-search-term');

const notes = await cave.notes.typed(bookSchema).search('my-search term');

```

### Render note

```ts
import { createCave } from '@petroglyph/core';
import { LocalFileSystem } from '@petroglyph/fs/local';
import { RemarkRenderer } from '@petroglyph/renderer/remark';
import { BM25SearchEngine } from '@petroglyph/search/bm25';


const cave = await createCave({
  fileSystem: new LocalFileSystem('path-to-folder'),
  renderer: new RemarkRenderer(),
  searchEngine: new BM25SearchEngine(),
});

const note = await cave.notes.get('Notes/my-note-1.md');
const { content } = await cave.notes.render(note);
// WikiLinks like [[Other Note]] are resolved using nearest-neighbor logic!
```

0.1.0

### Files

```ts
const result = await cave.files.listAll();

const file = await cave.files.get('my-file.pdf')

const result = await cave.files.search('file');

const contentStream = await cave.files.stream(file)

const contentStr = await cave.files.content(file)
```

0.2.0

### Bases

```ts

const bases = await cave.bases.listAll();

const base = await cave.bases.get('my-base.base');

const bases = await cave.bases.search('my-base');
```

0.3.0

### Render bases views

```ts

const base = await cave.bases.get('my-base.base');

const view = await cave.bases.render(base, 'my-view');
```

0.4.0

### Canvases

```ts
const canvases = await cave.canvases.listAll();

const canvas = await cave.canvases.get('my-canvas.canvas');

const canvases = await cave.canvases.search('my-canvas');
```


## Advanced Markdown Syntax

Petroglyph supports all the markdown syntax from Obsidian. For more information please check here: https://help.obsidian.md/obsidian-flavored-markdown

It also supports some custom components (for example bases or canvas) using the code block syntax.
