import { describe, it, expect, beforeEach } from 'bun:test';
import { VirtualFileSystem } from '@petroglyph/fs';
import { createCave } from '../cave';
import type { Graph } from '../types';

describe('GraphNamespace', () => {
  let fs: VirtualFileSystem;

  beforeEach(() => {
    fs = new VirtualFileSystem({
      'Notes': {
        'note-a.md': `---
title: Note A
related: "[[note-b]]"
---
# Note A

This links to [[note-b]] and [[note-c]].

Also embeds ![[note-d]].
`,
        'note-b.md': `---
title: Note B
---
# Note B

This links back to [[note-a]] and to [Note C](note-c.md).
`,
        'note-c.md': `---
title: Note C
---
# Note C

An isolated note that only receives links.
`,
        'note-d.md': `---
title: Note D
---
# Note D

An embedded note that links to [[note-e]].
`,
      },
      'Journal': {
        'note-e.md': `---
title: Note E
---
# Note E

Links to a [[nonexistent-note]] that doesn't exist.
`,
      },
    });
  });

  describe('full()', () => {
    it('should return all notes as nodes', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full();

      expect(graph.nodes).toHaveLength(5);
      expect(graph.nodes.every((n) => n.exists)).toBe(true);

      const nodeNames = graph.nodes.map((n) => n.name).sort();
      expect(nodeNames).toEqual(['note-a', 'note-b', 'note-c', 'note-d', 'note-e']);
    });

    it('should create edges for wikilinks', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full();

      // note-a links to note-b via wikilink
      const wikiEdge = graph.edges.find(
        (e) => e.source === 'Notes/note-a.md' && e.target === 'Notes/note-b.md' && e.type === 'wikilink'
      );
      expect(wikiEdge).toBeDefined();
    });

    it('should create edges for embeds', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full();

      // note-a embeds note-d
      const embedEdge = graph.edges.find(
        (e) => e.source === 'Notes/note-a.md' && e.target === 'Notes/note-d.md' && e.type === 'embed'
      );
      expect(embedEdge).toBeDefined();
    });

    it('should create edges for markdown links', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full();

      // note-b links to note-c via markdown link
      const mdEdge = graph.edges.find(
        (e) => e.source === 'Notes/note-b.md' && e.target === 'Notes/note-c.md' && e.type === 'markdown'
      );
      expect(mdEdge).toBeDefined();
    });

    it('should create edges for frontmatter links', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full();

      // note-a has related: [[note-b]] in frontmatter
      const fmEdge = graph.edges.find(
        (e) => e.source === 'Notes/note-a.md' && e.target === 'Notes/note-b.md' && e.type === 'frontmatter'
      );
      expect(fmEdge).toBeDefined();
    });

    it('should not include unresolved links by default', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full();

      // note-e links to nonexistent-note which doesn't exist
      const unresolvedNode = graph.nodes.find((n) => n.name === 'nonexistent-note');
      expect(unresolvedNode).toBeUndefined();

      const unresolvedEdge = graph.edges.find((e) => e.target.includes('nonexistent'));
      expect(unresolvedEdge).toBeUndefined();
    });

    it('should include unresolved links when includeUnresolved is true', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full({ includeUnresolved: true });

      // Should have the unresolved node
      const unresolvedNode = graph.nodes.find((n) => n.name === 'nonexistent-note');
      expect(unresolvedNode).toBeDefined();
      expect(unresolvedNode!.exists).toBe(false);

      // Should have edge to unresolved node
      const unresolvedEdge = graph.edges.find((e) => e.target.includes('nonexistent'));
      expect(unresolvedEdge).toBeDefined();
      expect(unresolvedEdge!.source).toBe('Journal/note-e.md');
    });

    it('should return empty graph for empty vault', async () => {
      const emptyFs = new VirtualFileSystem();
      const cave = await createCave({ fileSystem: emptyFs });
      const graph = await cave.graph.full();

      expect(graph.nodes).toHaveLength(0);
      expect(graph.edges).toHaveLength(0);
    });
  });

  describe('partial()', () => {
    it('should return starting note and its direct links with depth 1', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.partial('Notes/note-a.md');

      // note-a links to note-b, note-c, and embeds note-d
      // Plus frontmatter link to note-b (deduplicated by nodesMap)
      expect(graph.nodes.length).toBeGreaterThanOrEqual(4);

      const nodeNames = graph.nodes.map((n) => n.name);
      expect(nodeNames).toContain('note-a');
      expect(nodeNames).toContain('note-b');
      expect(nodeNames).toContain('note-c');
      expect(nodeNames).toContain('note-d');
    });

    it('should include second-level links with depth 2', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.partial('Notes/note-a.md', { depth: 2 });

      const nodeNames = graph.nodes.map((n) => n.name);

      // note-a -> note-d -> note-e (second level)
      expect(nodeNames).toContain('note-e');
    });

    it('should use default depth of 1', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.partial('Notes/note-d.md');

      const nodeNames = graph.nodes.map((n) => n.name);

      // note-d links to note-e
      expect(nodeNames).toContain('note-d');
      expect(nodeNames).toContain('note-e');

      // note-e links to nonexistent-note, but that's depth 2
      // Without includeUnresolved, we shouldn't see it anyway
    });

    it('should handle depth 0 (only starting node)', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.partial('Notes/note-a.md', { depth: 0 });

      // Only the starting node
      expect(graph.nodes).toHaveLength(1);
      expect(graph.nodes[0]!.name).toBe('note-a');
      expect(graph.edges).toHaveLength(0);
    });

    it('should include unresolved in partial graph when specified', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.partial('Journal/note-e.md', { includeUnresolved: true });

      const unresolvedNode = graph.nodes.find((n) => n.name === 'nonexistent-note');
      expect(unresolvedNode).toBeDefined();
      expect(unresolvedNode!.exists).toBe(false);
    });

    it('should not duplicate nodes when traversing', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.partial('Notes/note-a.md', { depth: 3 });

      // Check for duplicates
      const paths = graph.nodes.map((n) => n.path);
      const uniquePaths = new Set(paths);
      expect(paths.length).toBe(uniquePaths.size);
    });

    it('should handle circular references', async () => {
      const cave = await createCave({ fileSystem: fs });
      // note-a -> note-b -> note-a (circular)
      const graph = await cave.graph.partial('Notes/note-a.md', { depth: 5 });

      // Should not infinite loop, and should have both nodes
      const nodeNames = graph.nodes.map((n) => n.name);
      expect(nodeNames).toContain('note-a');
      expect(nodeNames).toContain('note-b');
    });

    it('should resolve note by wikilink format', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.partial('[[note-d]]');

      const nodeNames = graph.nodes.map((n) => n.name);
      expect(nodeNames).toContain('note-d');
      expect(nodeNames).toContain('note-e');
    });

    it('should resolve note by name', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.partial('note-c');

      // note-c has no outgoing links
      expect(graph.nodes).toHaveLength(1);
      expect(graph.nodes[0]!.name).toBe('note-c');
      expect(graph.edges).toHaveLength(0);
    });
  });

  describe('edge types', () => {
    it('should correctly distinguish between all edge types', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full();

      const edgeTypes = new Set(graph.edges.map((e) => e.type));

      expect(edgeTypes.has('wikilink')).toBe(true);
      expect(edgeTypes.has('embed')).toBe(true);
      expect(edgeTypes.has('markdown')).toBe(true);
      expect(edgeTypes.has('frontmatter')).toBe(true);
    });

    it('should create multiple edges from same source to same target with different types', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full();

      // note-a has both a wikilink and frontmatter link to note-b
      const edgesToB = graph.edges.filter(
        (e) => e.source === 'Notes/note-a.md' && e.target === 'Notes/note-b.md'
      );

      expect(edgesToB.length).toBeGreaterThanOrEqual(2);

      const types = edgesToB.map((e) => e.type);
      expect(types).toContain('wikilink');
      expect(types).toContain('frontmatter');
    });
  });

  describe('node properties', () => {
    it('should include correct properties for existing nodes', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full();

      const nodeA = graph.nodes.find((n) => n.name === 'note-a');
      expect(nodeA).toBeDefined();
      expect(nodeA!.id).toBe('Notes/note-a.md');
      expect(nodeA!.path).toBe('Notes/note-a.md');
      expect(nodeA!.exists).toBe(true);
    });

    it('should include correct properties for unresolved nodes', async () => {
      const cave = await createCave({ fileSystem: fs });
      const graph = await cave.graph.full({ includeUnresolved: true });

      const unresolvedNode = graph.nodes.find((n) => !n.exists);
      expect(unresolvedNode).toBeDefined();
      expect(unresolvedNode!.name).toBe('nonexistent-note');
      expect(unresolvedNode!.path).toBe('nonexistent-note.md');
      expect(unresolvedNode!.exists).toBe(false);
    });
  });
});

