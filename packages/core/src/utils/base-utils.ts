import { parseYaml } from '@petroglyph/utils/yaml';

import type {
  Base,
  BaseView,
  TableView,
  CardsView,
  MapView,
  KanbanView,
  MiniCalendarView,
  CalendarView,
} from '@petroglyph/bases';
import { InvalidBaseError } from '../errors';

/**
 * Check if a path is a base file (.base extension)
 */
export function isBaseFile(path: string): boolean {
  return path.toLowerCase().endsWith('.base');
}

/**
 * Get the base name from a path (without extension)
 */
export function getBaseName(path: string): string {
  const parts = path.split('/');
  const filename = parts[parts.length - 1] ?? path;
  return filename.replace(/\.base$/i, '');
}

/**
 * Normalize a base path
 */
export function normalizeBasePath(path: string): string {
  // Remove leading slashes
  let normalized = path.replace(/^\/+/, '');

  // Ensure .base extension
  if (!normalized.toLowerCase().endsWith('.base')) {
    normalized += '.base';
  }

  return normalized;
}

/**
 * Raw parsed base data from YAML
 */
interface RawBaseData {
  filters?: unknown;
  properties?: Record<string, { displayName?: string }>;
  formulas?: Record<string, string>;
  views?: unknown[];
}

/**
 * Parse base YAML content into a partial Base object
 * Returns the parsed data without id, name, path, timestamps (those are added by the caller)
 */
export function parseBaseYaml(
  content: string,
  path: string
): Omit<Base, 'id' | 'name' | 'path' | 'createdAt' | 'modifiedAt' | 'rawContent'> {
  let parsed: RawBaseData;

  try {
    parsed = parseYaml(content) as RawBaseData;
  } catch (error) {
    throw new InvalidBaseError(path, 'Failed to parse YAML', error);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new InvalidBaseError(path, 'Base file must contain a valid YAML object');
  }

  return parsed as Omit<Base, 'id' | 'name' | 'path' | 'createdAt' | 'modifiedAt' | 'rawContent'>;
}

/**
 * Get a view by name or index from a base
 * @param base - The base containing views
 * @param viewId - View name (string) or index (number)
 * @returns The view if found, undefined otherwise
 */
export function getViewByNameOrIndex(
  base: Base,
  viewId: string | number
): BaseView | undefined {
  if (typeof viewId === 'number') {
    // Get by index
    if (viewId >= 0 && viewId < base.views.length) {
      return base.views[viewId];
    }
    return undefined;
  }

  // Get by name
  return base.views.find((view) => view.name === viewId);
}

/**
 * Type guard for TableView
 */
export function isTableView(view: BaseView): view is TableView {
  return view.type === 'table';
}

/**
 * Type guard for CardsView
 */
export function isCardsView(view: BaseView): view is CardsView {
  return view.type === 'cards';
}

/**
 * Type guard for MapView
 */
export function isMapView(view: BaseView): view is MapView {
  return view.type === 'map';
}

/**
 * Type guard for KanbanView
 */
export function isKanbanView(view: BaseView): view is KanbanView {
  return view.type === 'tasknotesKanban';
}

/**
 * Type guard for MiniCalendarView
 */
export function isMiniCalendarView(view: BaseView): view is MiniCalendarView {
  return view.type === 'tasknotesMiniCalendar';
}

/**
 * Type guard for CalendarView
 */
export function isCalendarView(view: BaseView): view is CalendarView {
  return view.type === 'tasknotesCalendar';
}

