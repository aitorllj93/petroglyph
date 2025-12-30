// ============================================
// Base Types (Obsidian Bases / .base files)
// ============================================

// ============================================
// Metadata Types (simplified for bases package)
// ============================================

/**
 * Position information for located elements
 */
export interface Position {
  /** Line number (1-indexed) */
  line: number;
  /** Column number (1-indexed) */
  column: number;
  /** Character offset from start of content */
  offset: number;
}

/**
 * A link found in the note (WikiLink or Markdown link)
 */
export interface Link {
  /** Original text of the link */
  original: string;
  /** Target path or URL */
  target: string;
  /** Display text (alias) if provided */
  displayText?: string;
  /** Type of link */
  type: 'wikilink' | 'markdown' | 'url';
  /** Whether this links to a heading (contains #) */
  hasHeading: boolean;
  /** The heading portion if present (after #) */
  heading?: string;
  /** Whether this links to a block (contains ^) */
  hasBlock: boolean;
  /** The block ID if present (after ^) */
  blockId?: string;
  /** Position in content */
  position: Position;
}

/**
 * An embedded element in the note
 */
export interface Embed {
  /** Original text of the embed */
  original: string;
  /** Target path */
  target: string;
  /** Display text (alias) if provided */
  displayText?: string;
  /** Type of embedded content */
  type: 'image' | 'audio' | 'video' | 'pdf' | 'note';
  /** Whether this embeds a specific heading */
  hasHeading: boolean;
  /** The heading portion if present */
  heading?: string;
  /** Whether this embeds a specific block */
  hasBlock: boolean;
  /** The block ID if present */
  blockId?: string;
  /** Position in content */
  position: Position;
}

/**
 * A tag found in the note
 */
export interface Tag {
  /** Original text including # */
  original: string;
  /** Tag name without # */
  tag: string;
  /** Position in content */
  position: Position;
}

/**
 * A heading in the note
 */
export interface Heading {
  /** Heading level (1-6) */
  level: number;
  /** Heading text content */
  text: string;
  /** Position in content */
  position: Position;
}

/**
 * A footnote definition
 */
export interface Footnote {
  /** Footnote identifier (e.g., "1" for [^1]) */
  id: string;
  /** Footnote content */
  content: string;
  /** Position in content */
  position: Position;
}

/**
 * A footnote reference in the text
 */
export interface FootnoteRef {
  /** Footnote identifier being referenced */
  id: string;
  /** Position in content */
  position: Position;
}

/**
 * A reference-style link definition
 */
export interface ReferenceLink {
  /** Reference identifier */
  id: string;
  /** URL the reference points to */
  url: string;
  /** Optional title */
  title?: string;
  /** Position in content */
  position: Position;
}

/**
 * A list item in the note
 */
export interface ListItem {
  /** The text content of the list item */
  text: string;
  /** Whether this is an ordered list item */
  ordered: boolean;
  /** Item number for ordered lists */
  order?: number;
  /** Nesting level (0 = top level) */
  level: number;
  /** Whether this is a task list item */
  isTask: boolean;
  /** Whether the task is completed (for task items) */
  isCompleted?: boolean;
  /** Position in content */
  position: Position;
}

/**
 * A block with an Obsidian block ID
 */
export interface Block {
  /** Block ID (text after ^) */
  id: string;
  /** The content of the block */
  content: string;
  /** Position in content */
  position: Position;
}

/**
 * A section of the document (divided by headings)
 */
export interface Section {
  /** Section heading (null for content before first heading) */
  heading: Heading | null;
  /** Section content (including the heading line) */
  content: string;
  /** Child sections (nested headings) */
  children: Section[];
  /** Start line (1-indexed) */
  startLine: number;
  /** End line (1-indexed, inclusive) */
  endLine: number;
}

/**
 * Complete metadata extracted from a note
 */
export interface NoteMetadata {
  /** WikiLinks and Markdown links found in content */
  links: Link[];
  /** Embedded content (![[...]]) */
  embeds: Embed[];
  /** Tags found in content (#tag) */
  tags: Tag[];
  /** Headings in the document */
  headings: Heading[];
  /** Footnote definitions */
  footnotes: Footnote[];
  /** Footnote references in text */
  footnoteRefs: FootnoteRef[];
  /** Reference-style link definitions */
  referenceLinks: ReferenceLink[];
  /** List items */
  listItems: ListItem[];
  /** Blocks with IDs (^block-id) */
  blocks: Block[];
  /** Document sections (divided by headings) */
  sections: Section[];
  /** Links found in frontmatter properties */
  frontmatterLinks: Link[];
}

// ============================================
// Note Types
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
 * Function type for resolving notes by ID or path
 */
export type NoteResolver = (id: string) => Note | undefined;

/**
 * Options for view execution
 */
export interface ExecuteOptions {
  /**
   * Reference to the note containing the embedded base.
   * Used for `this.*` expressions in filters.
   */
  thisNote?: Note;

  /**
   * Function to resolve notes by ID or path.
   * Used for `file(id)` function in filters to access other notes.
   */
  noteResolver?: NoteResolver;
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
   * @param options - Optional execution options (thisNote, noteResolver)
   * @returns The view data with filtered/processed items
   */
  execute<T = Record<string, unknown>>(
    base: Base,
    view: BaseView,
    notes: Note[],
    options?: ExecuteOptions
  ): Promise<ViewData<T>>;
}
