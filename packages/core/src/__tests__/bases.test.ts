import { describe, it, expect, beforeEach } from 'bun:test';
import { VirtualFileSystem } from '@petroglyph/fs';
import { createCave } from '../cave';
import {
  BaseNotFoundError,
  AmbiguousBaseError,
  ViewNotFoundError,
  ViewExecutorNotConfiguredError,
} from '../errors';
import type { Base, BaseView, IViewExecutor, ViewData, Note } from '../types';

// Sample base YAML content
const tableBaseYaml = `
filters:
  and:
    - "type = 'book'"
    - "status = 'reading'"
properties:
  title:
    displayName: Book Title
  author:
    displayName: Author Name
formulas:
  readingProgress: "completed / total * 100"
views:
  - type: table
    name: Reading List
    columnSize:
      title: 200
      author: 150
    sort:
      - property: title
        direction: ASC
  - type: cards
    name: Card View
    image: cover
`;

const kanbanBaseYaml = `
views:
  - type: tasknotesKanban
    name: Project Board
    columnOrder:
      - Backlog
      - In Progress
      - Done
    columnWidth: 300
    hideEmptyColumns: true
`;

const calendarBaseYaml = `
views:
  - type: tasknotesCalendar
    name: Schedule
    dateProperty: dueDate
    options:
      calendarView: timeGridWeek
      firstDay: 1
      slotDuration: "00:30:00"
      showScheduled: true
`;

const mapBaseYaml = `
views:
  - type: map
    name: Locations
    coordinates: location
    defaultZoom: 12
    markerIcon: marker
`;

const simpleBaseYaml = `
views:
  - type: table
`;

describe('BasesNamespace', () => {
  let fs: VirtualFileSystem;

  beforeEach(() => {
    fs = new VirtualFileSystem({
      Bases: {
        'reading-list.base': tableBaseYaml,
        'projects.base': kanbanBaseYaml,
        nested: {
          'calendar.base': calendarBaseYaml,
          'locations.base': mapBaseYaml,
        },
      },
      Other: {
        'simple.base': simpleBaseYaml,
        'projects.base': kanbanBaseYaml, // Duplicate name in different folder
      },
      Notes: {
        'note.md': '# A Note\n\nThis is a note.',
      },
    });
  });

  describe('listAll()', () => {
    it('should list all bases in the cave', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.listAll();

      // 6 bases total:
      // - Bases/reading-list.base
      // - Bases/projects.base
      // - Bases/nested/calendar.base
      // - Bases/nested/locations.base
      // - Other/simple.base
      // - Other/projects.base
      expect(result.items).toHaveLength(6);
      expect(result.total).toBe(6);
      expect(result.hasMore).toBe(false);
    });

    it('should correctly parse base properties', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.listAll();

      const readingList = result.items.find(
        (b) => b.path === 'Bases/reading-list.base'
      );
      expect(readingList).toBeDefined();
      expect(readingList!.name).toBe('reading-list');
      expect(readingList!.views).toHaveLength(2);
      expect(readingList!.properties).toBeDefined();
      expect(readingList!.properties!.title!.displayName).toBe('Book Title');
      expect(readingList!.formulas).toBeDefined();
      expect(readingList!.formulas!.readingProgress).toBeDefined();
    });

    it('should parse filter groups correctly', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.listAll();

      const readingList = result.items.find(
        (b) => b.path === 'Bases/reading-list.base'
      );
      expect(readingList!.filters).toBeDefined();
      expect('and' in readingList!.filters!).toBe(true);
    });

    it('should return empty result for vault without bases', async () => {
      const noBasesFs = new VirtualFileSystem({
        'note.md': '# A Note',
        'file.txt': 'text content',
      });
      const cave = await createCave({ fileSystem: noBasesFs });
      const result = await cave.bases.listAll();

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should support pagination with limit', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.listAll({ limit: 2 });

      expect(result.items).toHaveLength(2);
      expect(result.total).toBe(6);
      expect(result.hasMore).toBe(true);
      expect(result.nextCursor).toBeDefined();
    });

    it('should support pagination with offset', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.listAll({ offset: 4, limit: 2 });

      expect(result.items).toHaveLength(2);
      expect(result.total).toBe(6);
      expect(result.hasMore).toBe(false);
    });
  });

  describe('get()', () => {
    it('should get a base by full path', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('Bases/reading-list.base');

      expect(base.path).toBe('Bases/reading-list.base');
      expect(base.name).toBe('reading-list');
      expect(base.views).toHaveLength(2);
    });

    it('should get a base by name only', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('reading-list');

      expect(base.path).toBe('Bases/reading-list.base');
    });

    it('should get a base by name with extension', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('reading-list.base');

      expect(base.path).toBe('Bases/reading-list.base');
    });

    it('should throw BaseNotFoundError for non-existent base', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(cave.bases.get('nonexistent')).rejects.toThrow(
        BaseNotFoundError
      );
    });

    it('should throw AmbiguousBaseError for duplicate names without nearest', async () => {
      const cave = await createCave({ fileSystem: fs });

      await expect(cave.bases.get('projects')).rejects.toThrow(
        AmbiguousBaseError
      );
    });

    it('should resolve ambiguous bases with nearest option', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('projects', {
        nearest: 'Other/simple.base',
      });

      expect(base.path).toBe('Other/projects.base');
    });

    it('should include file timestamps', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('Bases/reading-list.base');

      expect(base.createdAt).toBeInstanceOf(Date);
      expect(base.modifiedAt).toBeInstanceOf(Date);
    });

    it('should include rawContent', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('Bases/reading-list.base');

      expect(base.rawContent).toBe(tableBaseYaml);
    });
  });

  describe('search()', () => {
    it('should search bases by filename', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.search('reading');

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.base.name).toBe('reading-list');
    });

    it('should search bases by path', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.search('nested');

      expect(result.items).toHaveLength(2);
      expect(
        result.items.every((r) => r.base.path.includes('nested'))
      ).toBe(true);
    });

    it('should be case-insensitive by default', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.search('READING');

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.base.name).toBe('reading-list');
    });

    it('should support case-sensitive search', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.search('READING', { caseSensitive: true });

      expect(result.items).toHaveLength(0);
    });

    it('should search only in filename with filenameOnly option', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.search('Bases', { filenameOnly: true });

      expect(result.items).toHaveLength(0);
    });

    it('should search only in path with pathOnly option', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.search('Bases', { pathOnly: true });

      expect(result.items.length).toBeGreaterThan(0);
    });

    it('should include match information', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.search('projects');

      expect(result.items.length).toBeGreaterThan(0);
      for (const item of result.items) {
        expect(item.matches.length).toBeGreaterThan(0);
        expect(item.matches[0]!.field).toMatch(/filename|path/);
      }
    });

    it('should support pagination', async () => {
      const cave = await createCave({ fileSystem: fs });
      const result = await cave.bases.search('', { limit: 2 });

      expect(result.items).toHaveLength(2);
      expect(result.hasMore).toBe(true);
    });
  });

  describe('view parsing', () => {
    it('should parse table views correctly', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('reading-list');

      const tableView = base.views.find((v) => v.type === 'table');
      expect(tableView).toBeDefined();
      expect(tableView!.name).toBe('Reading List');

      if (tableView!.type === 'table') {
        expect(tableView.columnSize).toBeDefined();
        expect(tableView.columnSize!.title).toBe(200);
      }
    });

    it('should parse cards views correctly', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('reading-list');

      const cardsView = base.views.find((v) => v.type === 'cards');
      expect(cardsView).toBeDefined();
      expect(cardsView!.name).toBe('Card View');

      if (cardsView!.type === 'cards') {
        expect(cardsView.image).toBe('cover');
      }
    });

    it('should parse kanban views correctly', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('Bases/projects.base');

      const kanbanView = base.views[0];
      expect(kanbanView!.type).toBe('tasknotesKanban');
      expect(kanbanView!.name).toBe('Project Board');

      if (kanbanView!.type === 'tasknotesKanban') {
        expect(kanbanView.columnOrder).toEqual(['Backlog', 'In Progress', 'Done']);
        expect(kanbanView.columnWidth).toBe(300);
        expect(kanbanView.hideEmptyColumns).toBe(true);
      }
    });

    it('should parse calendar views correctly', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('Bases/nested/calendar.base');

      const calendarView = base.views[0];
      expect(calendarView!.type).toBe('tasknotesCalendar');
      expect(calendarView!.name).toBe('Schedule');

      if (calendarView!.type === 'tasknotesCalendar') {
        expect(calendarView.dateProperty).toBe('dueDate');
        expect(calendarView.options).toBeDefined();
        expect(calendarView.options!.calendarView).toBe('timeGridWeek');
        expect(calendarView.options!.firstDay).toBe(1);
        expect(calendarView.options!.slotDuration).toBe('00:30:00');
      }
    });

    it('should parse map views correctly', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('Bases/nested/locations.base');

      const mapView = base.views[0];
      expect(mapView!.type).toBe('map');
      expect(mapView!.name).toBe('Locations');

      if (mapView!.type === 'map') {
        expect(mapView.coordinates).toBe('location');
        expect(mapView.defaultZoom).toBe(12);
        expect(mapView.markerIcon).toBe('marker');
      }
    });

    it('should parse sort configuration correctly', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('reading-list');

      const tableView = base.views.find((v) => v.type === 'table');
      expect(tableView!.sort).toBeDefined();
      expect(tableView!.sort).toHaveLength(1);
      expect(tableView!.sort![0]!.property).toBe('title');
      expect(tableView!.sort![0]!.direction).toBe('ASC');
    });
  });

  describe('executeView()', () => {
    it('should throw ViewExecutorNotConfiguredError when no executor is configured', async () => {
      const cave = await createCave({ fileSystem: fs });
      const base = await cave.bases.get('reading-list');

      await expect(cave.bases.executeView(base, 0)).rejects.toThrow(
        ViewExecutorNotConfiguredError
      );
    });

    it('should throw ViewNotFoundError for non-existent view index', async () => {
      const mockExecutor: IViewExecutor = {
        execute: async () => ({ type: 'table', view: {} as BaseView, items: [] }),
      };

      const cave = await createCave({ fileSystem: fs, viewExecutor: mockExecutor });
      const base = await cave.bases.get('reading-list');

      await expect(cave.bases.executeView(base, 99)).rejects.toThrow(
        ViewNotFoundError
      );
    });

    it('should throw ViewNotFoundError for non-existent view name', async () => {
      const mockExecutor: IViewExecutor = {
        execute: async () => ({ type: 'table', view: {} as BaseView, items: [] }),
      };

      const cave = await createCave({ fileSystem: fs, viewExecutor: mockExecutor });
      const base = await cave.bases.get('reading-list');

      await expect(cave.bases.executeView(base, 'Non-existent View')).rejects.toThrow(
        ViewNotFoundError
      );
    });

    it('should call executor with correct parameters by index', async () => {
      let executedBase: Base | null = null;
      let executedView: BaseView | null = null;
      let executedNotes: Note[] = [];

      const mockExecutor: IViewExecutor = {
        execute: async (base, view, notes) => {
          executedBase = base;
          executedView = view;
          executedNotes = notes;
          return { type: view.type, view, items: [] };
        },
      };

      const cave = await createCave({ fileSystem: fs, viewExecutor: mockExecutor });
      const base = await cave.bases.get('reading-list');

      await cave.bases.executeView(base, 0);

      expect(executedBase).toBe(base);
      expect(executedView).toBe(base.views[0]);
      expect(executedNotes).toBeDefined();
    });

    it('should call executor with correct parameters by name', async () => {
      let executedView: BaseView | null = null;

      const mockExecutor: IViewExecutor = {
        execute: async (base, view, notes) => {
          executedView = view;
          return { type: view.type, view, items: [] };
        },
      };

      const cave = await createCave({ fileSystem: fs, viewExecutor: mockExecutor });
      const base = await cave.bases.get('reading-list');

      await cave.bases.executeView(base, 'Card View');

      expect(executedView!.name).toBe('Card View');
      expect(executedView!.type).toBe('cards');
    });

    it('should return ViewData from executor', async () => {
      const mockNotes: Note[] = [
        {
          id: 'note1.md',
          name: 'note1',
          path: 'note1.md',
          frontmatter: {},
          content: 'content',
          rawContent: 'content',
          createdAt: new Date(),
          modifiedAt: new Date(),
          metadata: {
            links: [],
            embeds: [],
            tags: [],
            headings: [],
            footnotes: [],
            footnoteRefs: [],
            referenceLinks: [],
            listItems: [],
            blocks: [],
            sections: [],
            frontmatterLinks: [],
          },
        },
      ];

      const mockExecutor: IViewExecutor = {
        execute: async (base, view) => ({
          type: view.type,
          view,
          items: mockNotes,
        }),
      };

      const cave = await createCave({ fileSystem: fs, viewExecutor: mockExecutor });
      const base = await cave.bases.get('reading-list');

      const result = await cave.bases.executeView(base, 0);

      expect(result.type).toBe('table');
      expect(result.view).toBe(base.views[0]);
      expect(result.items).toEqual(mockNotes);
    });
  });

  describe('integration with other namespaces', () => {
    it('should have all namespaces available on cave', async () => {
      const cave = await createCave({ fileSystem: fs });

      expect(cave.notes).toBeDefined();
      expect(cave.files).toBeDefined();
      expect(cave.bases).toBeDefined();
    });

    it('should not mix bases with notes or files', async () => {
      const cave = await createCave({ fileSystem: fs });

      const bases = await cave.bases.listAll();
      const notes = await cave.notes.listAll();
      const files = await cave.files.listAll();

      expect(bases.items.every((b) => b.path.endsWith('.base'))).toBe(true);
      expect(notes.items.every((n) => n.path.endsWith('.md'))).toBe(true);
      expect(
        files.items.every(
          (f) => !f.path.endsWith('.md') && !f.path.endsWith('.base')
        )
      ).toBe(true);
    });
  });
});

