import { Canvas } from "@petroglyph/canvases";
import { parseYaml } from "@petroglyph/utils/yaml";
import { InvalidCanvasError } from "../errors";

/**
 * Check if a path is a canvas file (.canvas extension)
 */
export function isCanvasFile(path: string): boolean {
  return path.toLowerCase().endsWith('.canvas');
}

/**
 * Get the canvas name from a path (without extension)
 */
export function getCanvasName(path: string): string {
  const parts = path.split('/');
  const filename = parts[parts.length - 1] ?? path;
  return filename.replace(/\.canvas$/i, '');
}


/**
 * Raw parsed base data from YAML
 */
interface RawCanvasData {}


/**
 * Parse canvas YAML content into a partial Canvas object
 * Returns the parsed data without id, name, path, timestamps (those are added by the caller)
 */
export function parseCanvasYAML(
  content: string,
  path: string
): Omit<Canvas, 'id' | 'name' | 'path' | 'createdAt' | 'modifiedAt' | 'rawContent'> {
  let parsed: RawCanvasData;

  try {
    parsed = parseYaml(content) as RawCanvasData;
  } catch (error) {
    throw new InvalidCanvasError(path, 'Failed to parse YAML', error);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new InvalidCanvasError(path, 'Canvas file must contain a valid YAML object');
  }

  return parsed as Omit<Canvas, 'id' | 'name' | 'path' | 'createdAt' | 'modifiedAt' | 'rawContent'>;
}
