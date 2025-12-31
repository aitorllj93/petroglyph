import type { IFileSystem, DirEntry } from '@petroglyph/fs';
import type { TreeOptions, TreeNode, FlatTreeEntry, ITreeNamespace } from '../types';

/**
 * Get the file extension from a path (without the dot)
 */
function getExtension(path: string): string | undefined {
  const lastDot = path.lastIndexOf('.');
  const lastSlash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));

  if (lastDot > lastSlash && lastDot < path.length - 1) {
    return path.slice(lastDot + 1).toLowerCase();
  }
  return undefined;
}

/**
 * Check if a file matches the extension filter
 */
function matchesExtensions(path: string, extensions?: string[]): boolean {
  if (!extensions || extensions.length === 0) {
    return true;
  }
  const ext = getExtension(path);
  return ext !== undefined && extensions.map(e => e.toLowerCase()).includes(ext);
}

/**
 * Tree namespace implementation
 */
export class TreeNamespace implements ITreeNamespace {
  constructor(private readonly fs: IFileSystem) {}

  /**
   * Build a nested tree structure recursively
   */
  private async buildNestedTree(
    basePath: string,
    currentDepth: number,
    options: TreeOptions
  ): Promise<TreeNode | null> {
    const { extensions, maxDepth } = options;

    // Get directory entries
    const entries = await this.fs.listDir(basePath || '.');

    // Sort entries: directories first, then files, alphabetically
    entries.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) {
        return a.isDirectory ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });

    const children: TreeNode[] = [];

    for (const entry of entries) {
      if (entry.isDirectory) {
        // Check depth limit before recursing
        if (maxDepth !== undefined && currentDepth >= maxDepth) {
          // Include directory but without children
          children.push({
            name: entry.name,
            path: entry.path,
            type: 'directory',
            children: [],
          });
        } else {
          // Recurse into directory
          const subtree = await this.buildNestedTree(
            entry.path,
            currentDepth + 1,
            options
          );

          // Only include directory if it has matching content or no filter
          if (subtree && (subtree.children?.length ?? 0) > 0) {
            children.push(subtree);
          } else if (!extensions || extensions.length === 0) {
            // Include empty directories when no filter is applied
            children.push({
              name: entry.name,
              path: entry.path,
              type: 'directory',
              children: [],
            });
          }
        }
      } else {
        // Check extension filter for files
        if (matchesExtensions(entry.path, extensions)) {
          children.push({
            name: entry.name,
            path: entry.path,
            type: 'file',
          });
        }
      }
    }

    // Build the current node
    const name = basePath ? basePath.split('/').pop() ?? basePath : '.';

    return {
      name,
      path: basePath || '.',
      type: 'directory',
      children,
    };
  }

  /**
   * Build a flat list structure recursively
   */
  private async buildFlatList(
    basePath: string,
    parentPath: string | null,
    currentDepth: number,
    options: TreeOptions,
    result: FlatTreeEntry[]
  ): Promise<void> {
    const { extensions, maxDepth } = options;

    // Get directory entries
    const entries = await this.fs.listDir(basePath || '.');

    // Sort entries: directories first, then files, alphabetically
    entries.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) {
        return a.isDirectory ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });

    for (const entry of entries) {
      if (entry.isDirectory) {
        // For flat list, we need to check if directory has matching content
        const hasMatchingContent = await this.directoryHasMatchingContent(
          entry.path,
          extensions,
          maxDepth !== undefined ? maxDepth - currentDepth : undefined
        );

        if (hasMatchingContent || !extensions || extensions.length === 0) {
          result.push({
            name: entry.name,
            path: entry.path,
            type: 'directory',
            depth: currentDepth,
            parentPath,
          });

          // Recurse if depth allows
          if (maxDepth === undefined || currentDepth < maxDepth) {
            await this.buildFlatList(
              entry.path,
              entry.path,
              currentDepth + 1,
              options,
              result
            );
          }
        }
      } else {
        // Check extension filter for files
        if (matchesExtensions(entry.path, extensions)) {
          result.push({
            name: entry.name,
            path: entry.path,
            type: 'file',
            depth: currentDepth,
            parentPath,
          });
        }
      }
    }
  }

  /**
   * Check if a directory contains any files matching the extension filter
   */
  private async directoryHasMatchingContent(
    dirPath: string,
    extensions?: string[],
    remainingDepth?: number
  ): Promise<boolean> {
    if (!extensions || extensions.length === 0) {
      return true;
    }

    if (remainingDepth !== undefined && remainingDepth < 0) {
      return false;
    }

    try {
      const entries = await this.fs.listDir(dirPath);

      for (const entry of entries) {
        if (entry.isFile) {
          if (matchesExtensions(entry.path, extensions)) {
            return true;
          }
        } else if (entry.isDirectory) {
          const hasContent = await this.directoryHasMatchingContent(
            entry.path,
            extensions,
            remainingDepth !== undefined ? remainingDepth - 1 : undefined
          );
          if (hasContent) {
            return true;
          }
        }
      }
    } catch {
      // Directory not accessible
    }

    return false;
  }

  /**
   * Get the cave structure as a nested tree
   */
  async nested(options: TreeOptions = {}): Promise<TreeNode> {
    const startPath = options.path ?? '';

    const tree = await this.buildNestedTree(startPath, 0, options);

    if (!tree) {
      // Return empty root if no matches
      return {
        name: startPath || '.',
        path: startPath || '.',
        type: 'directory',
        children: [],
      };
    }

    return tree;
  }

  /**
   * Get the cave structure as a flat list
   */
  async flat(options: TreeOptions = {}): Promise<FlatTreeEntry[]> {
    const startPath = options.path ?? '';
    const result: FlatTreeEntry[] = [];

    await this.buildFlatList(startPath, null, 0, options, result);

    return result;
  }
}

