// ============================================
// Base Types (Obsidian Bases / .base files)
// ============================================

export interface Note<T = Record<string, unknown>> {
  /** Unique identifier - relative path from cave root: "Notes/my-note.md" */
  id: string;
  /** Name without extension: "my-note" */
  name: string;
  /** Full path relative to cave root */
  path: string;
  /** Parsed frontmatter metadata */
  frontmatter: T;
  /** Content without frontmatter */
  content: string;
  /** Original raw content including frontmatter */
  rawContent: string;
  /** File creation timestamp */
  createdAt: Date;
  /** File modification timestamp */
  modifiedAt: Date;
  /** Extracted metadata (links, embeds, tags, headings, etc.) */
  metadata: NoteMetadata;
}

/**
 * Filter group for base queries (recursive structure)
 */
export type BaseFilterGroup =
  | { and: BaseFilter[] }
  | { or: BaseFilter[] }
  | { not: BaseFilter };

/**
 * Filter expression - either a string query or a filter group
 */
export type BaseFilter = string | BaseFilterGroup;

/**
 * View types supported by Obsidian Bases
 */
export type BaseViewType =
  | 'table'
  | 'cards'
  | 'map'
  | 'tasknotesKanban'
  | 'tasknotesMiniCalendar'
  | 'tasknotesCalendar';

/**
 * Sort direction
 */
export type SortDirection = 'ASC' | 'DESC';

/**
 * Group by configuration
 */
export interface BaseGroupBy {
  /** Property to group by */
  property: string;
  /** Sort direction for groups */
  direction: SortDirection;
}

/**
 * Sort configuration
 */
export interface BaseSort {
  /** Property to sort by */
  property: string;
  /** Sort direction */
  direction: SortDirection;
}

/**
 * Common properties for all view types
 */
export interface BaseViewCommon {
  /** View type */
  type: BaseViewType;
  /** Optional view name */
  name?: string;
  /** Optional filters specific to this view */
  filters?: BaseFilter;
  /** Group by configuration */
  groupBy?: BaseGroupBy;
  /** Order of items (array of IDs) */
  order?: string[];
  /** Sort configurations */
  sort?: BaseSort[];
}

/**
 * Table view configuration
 */
export interface TableView extends BaseViewCommon {
  type: 'table';
  /** Column sizes by property name */
  columnSize?: Record<string, number>;
}

/**
 * Cards view configuration
 */
export interface CardsView extends BaseViewCommon {
  type: 'cards';
  /** Property to use as card image */
  image?: string;
}

/**
 * Map view configuration
 */
export interface MapView extends BaseViewCommon {
  type: 'map';
  /** Property containing coordinates (e.g., "note.coordinates") */
  coordinates?: string;
  /** Default center (e.g., "[50.07, 36.4]") */
  center?: string;
  /** Default zoom level */
  defaultZoom?: number;
  /** Property for marker icon */
  markerIcon?: string;
  /** Property for marker color */
  markerColor?: string;
}

/**
 * Kanban view configuration
 */
export interface KanbanView extends BaseViewCommon {
  type: 'tasknotesKanban';
  /** Order of columns */
  columnOrder?: string[];
  /** Column width in pixels */
  columnWidth?: number;
  /** Enable search in kanban */
  enableSearch?: boolean;
  /** Hide columns with no items */
  hideEmptyColumns?: boolean;
}

/**
 * Mini calendar view configuration
 */
export interface MiniCalendarView extends BaseViewCommon {
  type: 'tasknotesMiniCalendar';
  /** Property containing the date */
  dateProperty?: string;
}

/**
 * Calendar options for full calendar view
 */
export interface CalendarOptions {
  /** Calendar view type */
  calendarView?: 'listWeek' | 'timeGridWeek';
  /** Custom day count */
  customDayCount?: number;
  /** First day of week (0-6) */
  firstDay?: number;
  /** Number of days in list view */
  listDayCount?: number;
  /** Show due dates */
  showDue?: boolean;
  /** Show property-based events */
  showPropertyBasedEvents?: boolean;
  /** Show recurring events */
  showRecurring?: boolean;
  /** Show scheduled events */
  showScheduled?: boolean;
  /** Show time blocks */
  showTimeBlocks?: boolean;
  /** Show time entries */
  showTimeEntries?: boolean;
  /** Slot duration (e.g., "00:30:00") */
  slotDuration?: string;
  /** Minimum time slot (e.g., "06:00:00") */
  slotMinTime?: string;
  /** Maximum time slot (e.g., "22:00:00") */
  slotMaxTime?: string;
  /** Property for start date */
  startDateProperty?: string;
  /** Property for title */
  titleProperty?: string;
}

/**
 * Full calendar view configuration
 */
export interface CalendarView extends BaseViewCommon {
  type: 'tasknotesCalendar';
  /** Property containing the date */
  dateProperty?: string;
  /** Calendar-specific options */
  options?: CalendarOptions;
}

/**
 * Union type for all view configurations
 */
export type BaseView =
  | TableView
  | CardsView
  | MapView
  | KanbanView
  | MiniCalendarView
  | CalendarView;

/**
 * Property configuration in a base
 */
export interface BaseProperty {
  /** Display name for the property */
  displayName?: string;
}

/**
 * Represents an Obsidian Base (.base file)
 */
export interface Base {
  /** Unique identifier - relative path from cave root */
  id: string;
  /** Name without extension */
  name: string;
  /** Full path relative to cave root */
  path: string;
  /** Global filters applied to all views */
  filters?: BaseFilter;
  /** Property configurations */
  properties?: Record<string, BaseProperty>;
  /** Formula definitions */
  formulas?: Record<string, string>;
  /** Views defined in the base */
  views: BaseView[];
  /** Original raw content (YAML) */
  rawContent: string;
  /** File creation timestamp */
  createdAt: Date;
  /** File modification timestamp */
  modifiedAt: Date;
}

/**
 * Result of executing a view
 */
export interface ViewData<T = Record<string, unknown>> {
  /** The type of view that was executed */
  type: BaseViewType;
  /** The view configuration */
  view: BaseView;
  /** Items returned by the view execution */
  items: T[];
}

/**
 * Interface for view executors (executes base views against notes)
 */
export interface IViewExecutor {
  /**
   * Execute a view against a set of notes
   * @param base - The base containing the view
   * @param view - The view configuration to execute
   * @param notes - The notes to execute the view against
   * @returns The view data with filtered/processed items
   */
  execute<T = Record<string, unknown>>(base: Base, view: BaseView, notes: Note[]): Promise<ViewData<T>>;
}
