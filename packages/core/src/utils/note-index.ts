import type { IFileSystem, DirEntry } from '@petroglyph/fs';
import { isMarkdownFile } from '@petroglyph/utils/markdown';
import { basenameWithoutExtension, findNearestMatch } from '@petroglyph/utils/path';

/**
 * An index of all notes in the cave for efficient resolution.
 * Maps lowercase note names to their full paths.
 *
 * This enables Obsidian-style resolution:
 * - Case-insensitive name matching
 * - Nearest neighbor resolution when multiple notes share the same name
 */
export class NoteIndex {
  /**
   * Map of lowercase note name → array of paths
   * Multiple paths when notes in different folders share the same name
   */
  private readonly nameToPathsMap: Map<string, string[]>;

  /**
   * Set of all known paths for quick existence checks
   */
  private readonly allPaths: Set<string>;

  private constructor(
    nameToPathsMap: Map<string, string[]>,
    allPaths: Set<string>
  ) {
    this.nameToPathsMap = nameToPathsMap;
    this.allPaths = allPaths;
  }

  /**
   * Build a note index by scanning the file system
   * @param fs - File system adapter
   * @returns A new NoteIndex instance
   */
  static async build(fs: IFileSystem): Promise<NoteIndex> {
    const nameToPathsMap = new Map<string, string[]>();
    const allPaths = new Set<string>();

    const scanDir = async (dir: string): Promise<void> => {
      let entries: DirEntry[];
      try {
        entries = await fs.listDir(dir || '.');
      } catch {
        return;
      }

      for (const entry of entries) {
        if (entry.isDirectory) {
          await scanDir(entry.path);
        } else if (isMarkdownFile(entry.path)) {
          const path = entry.path;
          const name = basenameWithoutExtension(path).toLowerCase();

          allPaths.add(path);

          const existing = nameToPathsMap.get(name) ?? [];
          existing.push(path);
          nameToPathsMap.set(name, existing);
        }
      }
    };

    await scanDir('');
    return new NoteIndex(nameToPathsMap, allPaths);
  }

  /**
   * Resolve a note name to a path using Obsidian-style resolution
   *
   * Resolution order:
   * 1. If name is a full path and exists, return it
   * 2. Search for notes with matching name (case-insensitive)
   * 3. If multiple matches, use nearest neighbor resolution
   *
   * @param nameOrPath - Note name or path (without extension is fine)
   * @param sourcePath - Source path for nearest resolution
   * @returns Resolved path or null if not found
   */
  resolve(nameOrPath: string, sourcePath?: string): string | null {
    // Normalize: remove .md extension if present, lowercase for lookup
    const normalized = nameOrPath.replace(/\.md$/i, '');
    const lookupName = normalized.toLowerCase();

    // Check if it's a direct path first
    const directPath = normalized + '.md';
    if (this.allPaths.has(directPath)) {
      return directPath;
    }

    // Also try the path as-is (might already include extension)
    if (this.allPaths.has(nameOrPath)) {
      return nameOrPath;
    }

    // Extract just the filename if it contains a path
    const lastSlash = lookupName.lastIndexOf('/');
    const justName = lastSlash >= 0 ? lookupName.slice(lastSlash + 1) : lookupName;

    // Look up by name
    const candidates = this.nameToPathsMap.get(justName);
    if (!candidates || candidates.length === 0) {
      return null;
    }

    // If only one match, return it
    if (candidates.length === 1) {
      return candidates[0]!;
    }

    // Multiple matches - use nearest resolution if sourcePath provided
    if (sourcePath) {
      return findNearestMatch(justName, candidates, sourcePath);
    }

    // No sourcePath - return first match (deterministic but arbitrary)
    return candidates[0]!;
  }

  /**
   * Check if a note exists by name or path
   * @param nameOrPath - Note name or path
   * @returns True if the note exists
   */
  exists(nameOrPath: string): boolean {
    return this.resolve(nameOrPath) !== null;
  }

  /**
   * Get all paths by a note name
   * @param name - Note name (case-insensitive)
   * @returns Array of paths or empty array
   */
  getPathsByName(name: string): string[] {
    const normalized = name.replace(/\.md$/i, '').toLowerCase();
    return this.nameToPathsMap.get(normalized) ?? [];
  }

  /**
   * Get all indexed paths
   * @returns Array of all note paths
   */
  getAllPaths(): string[] {
    return Array.from(this.allPaths);
  }

  /**
   * Get the number of indexed notes
   */
  get size(): number {
    return this.allPaths.size;
  }

  /**
   * Check if a specific path exists in the index
   * @param path - Full path to check
   */
  hasPath(path: string): boolean {
    return this.allPaths.has(path);
  }

  /**
   * Add a path to the index (for incremental updates)
   * @param path - Full path to add
   */
  addPath(path: string): void {
    if (!isMarkdownFile(path) || this.allPaths.has(path)) {
      return;
    }

    const name = basenameWithoutExtension(path).toLowerCase();
    this.allPaths.add(path);

    const existing = this.nameToPathsMap.get(name) ?? [];
    existing.push(path);
    this.nameToPathsMap.set(name, existing);
  }

  /**
   * Remove a path from the index (for incremental updates)
   * @param path - Full path to remove
   */
  removePath(path: string): void {
    if (!this.allPaths.has(path)) {
      return;
    }

    const name = basenameWithoutExtension(path).toLowerCase();
    this.allPaths.delete(path);

    const existing = this.nameToPathsMap.get(name);
    if (existing) {
      const filtered = existing.filter((p) => p !== path);
      if (filtered.length === 0) {
        this.nameToPathsMap.delete(name);
      } else {
        this.nameToPathsMap.set(name, filtered);
      }
    }
  }
}

