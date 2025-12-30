import { parse as parseYaml } from 'yaml';
import type {
  Base,
  BaseView,
  BaseFilter,
  BaseFilterGroup,
  BaseGroupBy,
  BaseSort,
  BaseViewType,
  TableView,
  CardsView,
  MapView,
  KanbanView,
  MiniCalendarView,
  CalendarView,
  CalendarOptions,
  BaseProperty,
} from '../types';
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

  // Parse views
  const views = parseViews(parsed.views, path);
  
  // Parse filters
  const filters = parsed.filters ? parseFilter(parsed.filters, path) : undefined;
  
  // Parse properties
  const properties = parseProperties(parsed.properties);
  
  // Parse formulas
  const formulas = parsed.formulas;

  return {
    filters,
    properties,
    formulas,
    views,
  };
}

/**
 * Parse views array from raw data
 */
function parseViews(rawViews: unknown[] | undefined, basePath: string): BaseView[] {
  if (!rawViews || !Array.isArray(rawViews)) {
    return [];
  }

  return rawViews.map((rawView, index) => parseView(rawView, basePath, index));
}

/**
 * Parse a single view from raw data
 */
function parseView(rawView: unknown, basePath: string, index: number): BaseView {
  if (!rawView || typeof rawView !== 'object') {
    throw new InvalidBaseError(basePath, `View at index ${index} is not a valid object`);
  }

  const view = rawView as Record<string, unknown>;
  const type = view.type as BaseViewType | undefined;

  if (!type || !isValidViewType(type)) {
    throw new InvalidBaseError(
      basePath,
      `View at index ${index} has invalid or missing type: ${type}`
    );
  }

  // Parse common properties
  const common = parseViewCommon(view, basePath);

  // Parse type-specific properties
  switch (type) {
    case 'table':
      return {
        ...common,
        type: 'table',
        columnSize: view.columnSize as Record<string, number> | undefined,
      } as TableView;

    case 'cards':
      return {
        ...common,
        type: 'cards',
        image: view.image as string | undefined,
      } as CardsView;

    case 'map':
      return {
        ...common,
        type: 'map',
        coordinates: view.coordinates as string | undefined,
        center: view.center as string | undefined,
        defaultZoom: view.defaultZoom as number | undefined,
        markerIcon: view.markerIcon as string | undefined,
        markerColor: view.markerColor as string | undefined,
      } as MapView;

    case 'tasknotesKanban':
      return {
        ...common,
        type: 'tasknotesKanban',
        columnOrder: view.columnOrder as string[] | undefined,
        columnWidth: view.columnWidth as number | undefined,
        enableSearch: view.enableSearch as boolean | undefined,
        hideEmptyColumns: view.hideEmptyColumns as boolean | undefined,
      } as KanbanView;

    case 'tasknotesMiniCalendar':
      return {
        ...common,
        type: 'tasknotesMiniCalendar',
        dateProperty: view.dateProperty as string | undefined,
      } as MiniCalendarView;

    case 'tasknotesCalendar':
      return {
        ...common,
        type: 'tasknotesCalendar',
        dateProperty: view.dateProperty as string | undefined,
        options: parseCalendarOptions(view.options),
      } as CalendarView;

    default:
      throw new InvalidBaseError(basePath, `Unknown view type: ${type}`);
  }
}

/**
 * Parse common view properties
 */
function parseViewCommon(
  view: Record<string, unknown>,
  basePath: string
): Omit<BaseView, 'type'> {
  return {
    name: view.name as string | undefined,
    filters: view.filters ? parseFilter(view.filters, basePath) : undefined,
    groupBy: parseGroupBy(view.groupBy),
    order: view.order as string[] | undefined,
    sort: parseSort(view.sort),
  } as Omit<BaseView, 'type'>;
}

/**
 * Parse groupBy configuration
 */
function parseGroupBy(raw: unknown): BaseGroupBy | undefined {
  if (!raw || typeof raw !== 'object') {
    return undefined;
  }

  const groupBy = raw as Record<string, unknown>;
  
  if (typeof groupBy.property !== 'string') {
    return undefined;
  }

  return {
    property: groupBy.property,
    direction: (groupBy.direction as 'ASC' | 'DESC') ?? 'ASC',
  };
}

/**
 * Parse sort configuration
 */
function parseSort(raw: unknown): BaseSort[] | undefined {
  if (!raw || !Array.isArray(raw)) {
    return undefined;
  }

  return raw
    .filter((s): s is Record<string, unknown> => s && typeof s === 'object')
    .map((s) => ({
      property: s.property as string,
      direction: (s.direction as 'ASC' | 'DESC') ?? 'ASC',
    }));
}

/**
 * Parse calendar options
 */
function parseCalendarOptions(raw: unknown): CalendarOptions | undefined {
  if (!raw || typeof raw !== 'object') {
    return undefined;
  }

  const opts = raw as Record<string, unknown>;

  return {
    calendarView: opts.calendarView as 'listWeek' | 'timeGridWeek' | undefined,
    customDayCount: opts.customDayCount as number | undefined,
    firstDay: opts.firstDay as number | undefined,
    listDayCount: opts.listDayCount as number | undefined,
    showDue: opts.showDue as boolean | undefined,
    showPropertyBasedEvents: opts.showPropertyBasedEvents as boolean | undefined,
    showRecurring: opts.showRecurring as boolean | undefined,
    showScheduled: opts.showScheduled as boolean | undefined,
    showTimeBlocks: opts.showTimeBlocks as boolean | undefined,
    showTimeEntries: opts.showTimeEntries as boolean | undefined,
    slotDuration: opts.slotDuration as string | undefined,
    slotMinTime: opts.slotMinTime as string | undefined,
    slotMaxTime: opts.slotMaxTime as string | undefined,
    startDateProperty: opts.startDateProperty as string | undefined,
    titleProperty: opts.titleProperty as string | undefined,
  };
}

/**
 * Parse filter expression (recursive)
 */
function parseFilter(raw: unknown, basePath: string): BaseFilter {
  if (typeof raw === 'string') {
    return raw;
  }

  if (!raw || typeof raw !== 'object') {
    throw new InvalidBaseError(basePath, 'Invalid filter expression');
  }

  const filter = raw as Record<string, unknown>;

  if ('and' in filter && Array.isArray(filter.and)) {
    return {
      and: filter.and.map((f) => parseFilter(f, basePath)),
    } as BaseFilterGroup;
  }

  if ('or' in filter && Array.isArray(filter.or)) {
    return {
      or: filter.or.map((f) => parseFilter(f, basePath)),
    } as BaseFilterGroup;
  }

  if ('not' in filter) {
    return {
      not: parseFilter(filter.not, basePath),
    } as BaseFilterGroup;
  }

  throw new InvalidBaseError(basePath, 'Invalid filter group: must have "and", "or", or "not" key');
}

/**
 * Parse properties configuration
 */
function parseProperties(
  raw: Record<string, { displayName?: string }> | undefined
): Record<string, BaseProperty> | undefined {
  if (!raw || typeof raw !== 'object') {
    return undefined;
  }

  const result: Record<string, BaseProperty> = {};
  
  for (const [key, value] of Object.entries(raw)) {
    if (value && typeof value === 'object') {
      result[key] = {
        displayName: value.displayName,
      };
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Check if a string is a valid view type
 */
function isValidViewType(type: string): type is BaseViewType {
  return [
    'table',
    'cards',
    'map',
    'tasknotesKanban',
    'tasknotesMiniCalendar',
    'tasknotesCalendar',
  ].includes(type);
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

