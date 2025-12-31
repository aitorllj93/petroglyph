import { basenameWithoutExtension } from '@petroglyph/utils/path';
import type {
  Note,
  INotesNamespace,
  IGraphNamespace,
  Graph,
  GraphNode,
  GraphEdge,
  GraphOptions,
  PartialGraphOptions,
  Link,
  Embed,
} from '../types';
import { NoteIndex } from '../utils';

/**
 * Determine the edge type from a link
 */
function getLinkEdgeType(link: Link): GraphEdge['type'] {
  if (link.type === 'wikilink') return 'wikilink';
  if (link.type === 'markdown') return 'markdown';
  return 'wikilink'; // url type shouldn't create internal edges
}

/**
 * Check if a link is internal (not an external URL)
 */
function isInternalLink(link: Link): boolean {
  return link.type !== 'url';
}

/**
 * Implementation of the graph namespace
 */
export class GraphNamespace implements IGraphNamespace {
  constructor(
    private readonly notes: INotesNamespace,
    private readonly index: NoteIndex
  ) {}

  /**
   * Generate a full graph of all notes and their connections
   */
  async full(options?: GraphOptions): Promise<Graph> {
    const includeUnresolved = options?.includeUnresolved ?? false;

    const nodesMap = new Map<string, GraphNode>();
    const edges: GraphEdge[] = [];

    // Get all notes
    const allNotesResult = await this.notes.listAll();

    // First pass: add all existing notes as nodes
    for (const note of allNotesResult.items) {
      nodesMap.set(note.path, {
        id: note.path,
        name: note.name,
        path: note.path,
        exists: true,
      });
    }

    // Second pass: process links and create edges
    for (const note of allNotesResult.items) {
      this.processNoteLinks(note, nodesMap, edges, includeUnresolved);
    }

    return {
      nodes: Array.from(nodesMap.values()),
      edges,
    };
  }

  /**
   * Generate a partial graph starting from a specific note
   */
  async partial(noteId: string, options?: PartialGraphOptions): Promise<Graph> {
    const includeUnresolved = options?.includeUnresolved ?? false;
    const depth = options?.depth ?? 1;

    const nodesMap = new Map<string, GraphNode>();
    const edges: GraphEdge[] = [];

    // Get the starting note
    const startNote = await this.notes.get(noteId);

    // Add the starting note as a node
    nodesMap.set(startNote.path, {
      id: startNote.path,
      name: startNote.name,
      path: startNote.path,
      exists: true,
    });

    // Track nodes to process at each depth level
    let currentLevel: Note[] = [startNote];

    // Process each depth level
    for (let d = 0; d < depth; d++) {
      const nextLevel: Note[] = [];

      for (const note of currentLevel) {
        // Get all link targets from this note
        const targets = this.extractLinkTargets(note, note.path);

        for (const { target, edgeType } of targets) {
          // Resolve the target to a path
          const resolvedPath = this.index.resolve(target, note.path);

          if (resolvedPath) {
            // Add edge
            edges.push({
              source: note.path,
              target: resolvedPath,
              type: edgeType,
            });

            // If we haven't seen this node yet, add it
            if (!nodesMap.has(resolvedPath)) {
              nodesMap.set(resolvedPath, {
                id: resolvedPath,
                name: basenameWithoutExtension(resolvedPath),
                path: resolvedPath,
                exists: true,
              });

              // If we have more depth to go, load this note for the next level
              if (d < depth - 1) {
                try {
                  const linkedNote = await this.notes.get(resolvedPath);
                  nextLevel.push(linkedNote);
                } catch {
                  // Note couldn't be loaded, skip
                }
              }
            }
          } else if (includeUnresolved) {
            // Create a normalized path for the unresolved link
            const unresolvedPath = target.endsWith('.md') ? target : `${target}.md`;

            // Add edge to unresolved target
            edges.push({
              source: note.path,
              target: unresolvedPath,
              type: edgeType,
            });

            // Add unresolved node if not already present
            if (!nodesMap.has(unresolvedPath)) {
              nodesMap.set(unresolvedPath, {
                id: unresolvedPath,
                name: basenameWithoutExtension(unresolvedPath),
                path: unresolvedPath,
                exists: false,
              });
            }
          }
        }
      }

      currentLevel = nextLevel;
    }

    return {
      nodes: Array.from(nodesMap.values()),
      edges,
    };
  }

  /**
   * Process all links from a note and add edges/nodes
   */
  private processNoteLinks(
    note: Note,
    nodesMap: Map<string, GraphNode>,
    edges: GraphEdge[],
    includeUnresolved: boolean
  ): void {
    const targets = this.extractLinkTargets(note, note.path);

    for (const { target, edgeType } of targets) {
      const resolvedPath = this.index.resolve(target, note.path);

      if (resolvedPath) {
        // Only add edge if target exists in our nodes
        if (nodesMap.has(resolvedPath)) {
          edges.push({
            source: note.path,
            target: resolvedPath,
            type: edgeType,
          });
        }
      } else if (includeUnresolved) {
        const unresolvedPath = target.endsWith('.md') ? target : `${target}.md`;

        // Add the unresolved node if not present
        if (!nodesMap.has(unresolvedPath)) {
          nodesMap.set(unresolvedPath, {
            id: unresolvedPath,
            name: basenameWithoutExtension(unresolvedPath),
            path: unresolvedPath,
            exists: false,
          });
        }

        // Add edge to unresolved target
        edges.push({
          source: note.path,
          target: unresolvedPath,
          type: edgeType,
        });
      }
    }
  }

  /**
   * Extract all link targets from a note with their edge types
   */
  private extractLinkTargets(
    note: Note,
    sourcePath: string
  ): Array<{ target: string; edgeType: GraphEdge['type'] }> {
    const targets: Array<{ target: string; edgeType: GraphEdge['type'] }> = [];

    // Process content links (wikilinks and markdown links)
    for (const link of note.metadata.links) {
      if (isInternalLink(link)) {
        targets.push({
          target: link.target,
          edgeType: getLinkEdgeType(link),
        });
      }
    }

    // Process embeds
    for (const embed of note.metadata.embeds) {
      // Only include note embeds, not images/files
      if (embed.type === 'note') {
        targets.push({
          target: embed.target,
          edgeType: 'embed',
        });
      }
    }

    // Process frontmatter links
    for (const link of note.metadata.frontmatterLinks) {
      if (isInternalLink(link)) {
        targets.push({
          target: link.target,
          edgeType: 'frontmatter',
        });
      }
    }

    return targets;
  }
}

