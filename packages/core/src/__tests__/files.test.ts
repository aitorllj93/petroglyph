import { describe, it, expect, beforeEach } from 'bun:test';
import { VirtualFileSystem } from '@petroglyph/fs';
import { createCave } from '../cave';
import { FileNotFoundError, AmbiguousFileError } from '../errors';
import type { IMetadataExtractor } from '../types';

describe('FilesNamespace', () => {
  let fs: VirtualFileSystem;

  beforeEach(() => {
    fs = new VirtualFileSystem({
      Assets: {
        'image.png': new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), // PNG header
        'document.pdf': new Uint8Array([0x25, 0x50, 0x44, 0x46]), // PDF header
        'photo.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), // JPEG header
        nested: {
          'audio.mp3': new Uint8Array([0x49, 0x44, 0x33]), // MP3 ID3 header
          'video.mp4': new Uint8Array([0x00, 0x00, 0x00, 0x18]),
        },
      },
      Documents: {
        'readme.txt': 'This is a text file with some content.',
        'data.json': '{"key": "value", "count": 42}',
        'document.pdf': new Uint8Array([0x25, 0x50, 0x44, 0x46]), // Same name, different folder
      },
      // Markdown files should be excluded
      Notes: {
        'note.md': '# A Note\n\nThis should not appear in files.',
      },
    });
  });

  describe('listAll()', () => {
    it('should list all non-markdown files in the cave', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.listAll();

      // Should not include .md files
      expect(result.items.every((f) => !f.path.endsWith('.md'))).toBe(true);
      expect(result.items).toHaveLength(8);
      expect(result.total).toBe(8);
      expect(result.hasMore).toBe(false);
    });

    it('should correctly identify file properties', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.listAll();

      const pngFile = result.items.find((f) => f.path === 'Assets/image.png');
      expect(pngFile).toBeDefined();
      expect(pngFile!.name).toBe('image.png');
      expect(pngFile!.extension).toBe('png');
      expect(pngFile!.mimeType).toBe('image/png');
      expect(pngFile!.size).toBe(8); // PNG header size
    });

    it('should correctly identify different MIME types', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.listAll();

      const pdfFile = result.items.find((f) => f.path === 'Assets/document.pdf');
      expect(pdfFile!.mimeType).toBe('application/pdf');

      const jpgFile = result.items.find((f) => f.path === 'Assets/photo.jpg');
      expect(jpgFile!.mimeType).toBe('image/jpeg');

      const mp3File = result.items.find((f) => f.path === 'Assets/nested/audio.mp3');
      expect(mp3File!.mimeType).toBe('audio/mpeg');

      const txtFile = result.items.find((f) => f.path === 'Documents/readme.txt');
      expect(txtFile!.mimeType).toBe('text/plain');

      const jsonFile = result.items.find((f) => f.path === 'Documents/data.json');
      expect(jsonFile!.mimeType).toBe('application/json');
    });

    it('should return empty result for vault with only markdown files', async () => {
      const mdOnlyFs = new VirtualFileSystem({
        'note1.md': '# Note 1',
        'note2.md': '# Note 2',
      });
      const cave = await createCave({ fileSystem: mdOnlyFs });
      const result = await cave.files.listAll();

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should support pagination with limit', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.listAll({ limit: 3 });

      expect(result.items).toHaveLength(3);
      expect(result.total).toBe(8);
      expect(result.hasMore).toBe(true);
      expect(result.nextCursor).toBeDefined();
    });

    it('should support pagination with offset', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.listAll({ offset: 5, limit: 3 });

      expect(result.items).toHaveLength(3);
      expect(result.total).toBe(8);
      expect(result.hasMore).toBe(false);
    });
  });

  describe('get()', () => {
    it('should get a file by full path', async () => {
      const cave = await createCave({ fileSystem: fs });
      const file = await cave.files.get('Assets/image.png');

      expect(file.path).toBe('Assets/image.png');
      expect(file.name).toBe('image.png');
      expect(file.extension).toBe('png');
    });

    it('should get a file by name only', async () => {
      const cave = await createCave({ fileSystem: fs });
      const file = await cave.files.get('image.png');

      expect(file.path).toBe('Assets/image.png');
    });

    it('should throw FileNotFoundError for non-existent file', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(cave.files.get('nonexistent.pdf')).rejects.toThrow(
        FileNotFoundError
      );
    });

    it('should throw AmbiguousFileError for duplicate names without nearest', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(cave.files.get('document.pdf')).rejects.toThrow(
        AmbiguousFileError
      );
    });

    it('should resolve ambiguous files with nearest option', async () => {
      const cave = await createCave({ fileSystem: fs });
      const file = await cave.files.get('document.pdf', {
        nearest: 'Documents/readme.txt',
      });

      expect(file.path).toBe('Documents/document.pdf');
    });

    it('should resolve ambiguous files to Assets when nearest is in Assets', async () => {
      const cave = await createCave({ fileSystem: fs });
      const file = await cave.files.get('document.pdf', {
        nearest: 'Assets/image.png',
      });

      expect(file.path).toBe('Assets/document.pdf');
    });

    it('should include file timestamps', async () => {
      const cave = await createCave({ fileSystem: fs });
      const file = await cave.files.get('Assets/image.png');

      expect(file.createdAt).toBeInstanceOf(Date);
      expect(file.modifiedAt).toBeInstanceOf(Date);
    });
  });

  describe('search()', () => {
    it('should search files by filename', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.search('image');

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.file.name).toBe('image.png');
    });

    it('should search files by path', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.search('nested');

      expect(result.items).toHaveLength(2);
      expect(result.items.every((r) => r.file.path.includes('nested'))).toBe(true);
    });

    it('should be case-insensitive by default', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.search('IMAGE');

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.file.name).toBe('image.png');
    });

    it('should support case-sensitive search', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.search('IMAGE', { caseSensitive: true });

      expect(result.items).toHaveLength(0);
    });

    it('should filter by extensions', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.search('', { extensions: ['pdf'] });

      expect(result.items).toHaveLength(2);
      expect(result.items.every((r) => r.file.extension === 'pdf')).toBe(true);
    });

    it('should search only in filename with filenameOnly option', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.search('Assets', { filenameOnly: true });

      expect(result.items).toHaveLength(0);
    });

    it('should search only in path with pathOnly option', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.search('Assets', { pathOnly: true });

      expect(result.items.length).toBeGreaterThan(0);
    });

    it('should include match information', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.search('document');

      expect(result.items.length).toBeGreaterThan(0);
      for (const item of result.items) {
        expect(item.matches.length).toBeGreaterThan(0);
        expect(item.matches[0]!.field).toMatch(/filename|path/);
      }
    });

    it('should support pagination', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.files.search('', { limit: 2 });

      expect(result.items).toHaveLength(2);
      expect(result.hasMore).toBe(true);
    });
  });

  describe('content()', () => {
    it('should read text file content', async () => {
      const cave = await createCave({ fileSystem: fs });
      const file = await cave.files.get('Documents/readme.txt');
      const content = await cave.files.content(file);

      expect(content.isText).toBe(true);
      expect(content.text).toBe('This is a text file with some content.');
      expect(content.data).toBeInstanceOf(Uint8Array);
    });

    it('should read JSON file content', async () => {
      const cave = await createCave({ fileSystem: fs });
      const file = await cave.files.get('Documents/data.json');
      const content = await cave.files.content(file);

      expect(content.isText).toBe(true);
      expect(content.text).toBe('{"key": "value", "count": 42}');
      expect(JSON.parse(content.text!)).toEqual({ key: 'value', count: 42 });
    });

    it('should read binary file content', async () => {
      const cave = await createCave({ fileSystem: fs });
      const file = await cave.files.get('Assets/image.png');
      const content = await cave.files.content(file);

      expect(content.isText).toBe(false);
      expect(content.text).toBeUndefined();
      expect(content.data).toBeInstanceOf(Uint8Array);
      expect(content.data.length).toBe(8);
    });
  });

  describe('stream()', () => {
    it('should return a ReadableStream', async () => {
      const cave = await createCave({ fileSystem: fs });
      const file = await cave.files.get('Assets/image.png');
      const stream = await cave.files.stream(file);

      expect(stream).toBeInstanceOf(ReadableStream);
    });

    it('should stream the correct content', async () => {
      const cave = await createCave({ fileSystem: fs });
      const file = await cave.files.get('Documents/readme.txt');
      const stream = await cave.files.stream(file);

      const reader = stream.getReader();
      const { value } = await reader.read();
      const text = new TextDecoder().decode(value);

      expect(text).toBe('This is a text file with some content.');
    });
  });

  describe('delete()', () => {
    it('should delete a file by path', async () => {
      const cave = await createCave({ fileSystem: fs });
      await cave.files.delete('Assets/image.png');

      await expect(cave.files.get('Assets/image.png')).rejects.toThrow(
        FileNotFoundError
      );
    });

    it('should delete a file by name', async () => {
      const cave = await createCave({ fileSystem: fs });
      await cave.files.delete('image.png');

      await expect(cave.files.get('Assets/image.png')).rejects.toThrow(
        FileNotFoundError
      );
    });

    it('should throw FileNotFoundError when deleting non-existent file', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(cave.files.delete('nonexistent.pdf')).rejects.toThrow(
        FileNotFoundError
      );
    });
  });

  describe('copy()', () => {
    it('should copy a file to a new location', async () => {
      const cave = await createCave({ fileSystem: fs });
      const copied = await cave.files.copy(
        'Assets/image.png',
        'Documents/image-copy.png'
      );

      expect(copied.path).toBe('Documents/image-copy.png');
      expect(copied.name).toBe('image-copy.png');

      // Original should still exist
      const original = await cave.files.get('Assets/image.png');
      expect(original).toBeDefined();
    });

    it('should preserve file content when copying', async () => {
      const cave = await createCave({ fileSystem: fs });
      await cave.files.copy('Documents/readme.txt', 'Assets/readme-copy.txt');

      const copied = await cave.files.get('Assets/readme-copy.txt');
      const content = await cave.files.content(copied);

      expect(content.text).toBe('This is a text file with some content.');
    });
  });

  describe('move()', () => {
    it('should move a file to a new location', async () => {
      const cave = await createCave({ fileSystem: fs });
      const moved = await cave.files.move(
        'Assets/image.png',
        'Documents/moved-image.png'
      );

      expect(moved.path).toBe('Documents/moved-image.png');
      expect(moved.name).toBe('moved-image.png');

      // Original should no longer exist
      await expect(cave.files.get('Assets/image.png')).rejects.toThrow(
        FileNotFoundError
      );
    });

    it('should preserve file content when moving', async () => {
      const cave = await createCave({ fileSystem: fs });
      await cave.files.move('Documents/readme.txt', 'Assets/readme-moved.txt');

      const moved = await cave.files.get('Assets/readme-moved.txt');
      const content = await cave.files.content(moved);

      expect(content.text).toBe('This is a text file with some content.');
    });
  });

  describe('metadata extractors', () => {
    it('should use custom metadata extractors', async () => {
      const mockExtractor: IMetadataExtractor = {
        supports: (ext) => ext === 'png',
        extract: async () => ({
          customField: 'customValue',
          dimensions: { width: 100, height: 100 },
        }),
      };

      const cave = await createCave({
        fileSystem: fs,
        metadataExtractors: [mockExtractor],
      });

      const file = await cave.files.get('Assets/image.png');

      expect(file.metadata.extended).toBeDefined();
      expect(file.metadata.extended!.customField).toBe('customValue');
      expect(file.metadata.extended!.dimensions).toEqual({
        width: 100,
        height: 100,
      });
    });

    it('should only call extractors for supported extensions', async () => {
      let callCount = 0;
      const mockExtractor: IMetadataExtractor = {
        supports: (ext) => ext === 'png',
        extract: async () => {
          callCount++;
          return { called: true };
        },
      };

      const cave = await createCave({
        fileSystem: fs,
        metadataExtractors: [mockExtractor],
      });

      // Get PNG - should call extractor
      await cave.files.get('Assets/image.png');
      expect(callCount).toBe(1);

      // Get PDF - should not call extractor
      await cave.files.get('Assets/document.pdf');
      expect(callCount).toBe(1);
    });

    it('should handle extractor errors gracefully', async () => {
      const failingExtractor: IMetadataExtractor = {
        supports: () => true,
        extract: async () => {
          throw new Error('Extraction failed');
        },
      };

      const cave = await createCave({
        fileSystem: fs,
        metadataExtractors: [failingExtractor],
      });

      // Should not throw, just skip the metadata
      const file = await cave.files.get('Assets/image.png');
      expect(file.metadata.extended).toBeUndefined();
    });

    it('should merge metadata from multiple extractors', async () => {
      const extractor1: IMetadataExtractor = {
        supports: (ext) => ext === 'png',
        extract: async () => ({ field1: 'value1' }),
      };

      const extractor2: IMetadataExtractor = {
        supports: (ext) => ext === 'png',
        extract: async () => ({ field2: 'value2' }),
      };

      const cave = await createCave({
        fileSystem: fs,
        metadataExtractors: [extractor1, extractor2],
      });

      const file = await cave.files.get('Assets/image.png');

      expect(file.metadata.extended!.field1).toBe('value1');
      expect(file.metadata.extended!.field2).toBe('value2');
    });
  });

  describe('integration with notes namespace', () => {
    it('should not include markdown files in files.listAll()', async () => {
      const cave = await createCave({ fileSystem: fs });

      const files = await cave.files.listAll();
      const notes = await cave.notes.listAll();

      expect(files.items.every((f) => !f.path.endsWith('.md'))).toBe(true);
      expect(notes.items.every((n) => n.path.endsWith('.md'))).toBe(true);
    });

    it('should have both namespaces available on cave', async () => {
      const cave = await createCave({ fileSystem: fs });

      expect(cave.notes).toBeDefined();
      expect(cave.files).toBeDefined();
    });
  });
});

