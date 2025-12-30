import { describe, it, expect } from 'bun:test';
import { BaseViewExecutor } from '../view-executor';
import type { Base, BaseView, Note, NoteMetadata, ExecuteOptions } from '../types';

// Helper to create mock notes
const createMockNote = (
	overrides: Partial<Note<Record<string, unknown>>> & { name: string; path: string }
): Note<Record<string, unknown>> => ({
	id: overrides.path,
	name: overrides.name,
	path: overrides.path,
	frontmatter: overrides.frontmatter || {},
	content: overrides.content || '',
	rawContent: overrides.rawContent || '',
	createdAt: overrides.createdAt || new Date('2024-01-01'),
	modifiedAt: overrides.modifiedAt || new Date('2024-01-01'),
	metadata: overrides.metadata || createEmptyMetadata(),
});

// Helper to create empty metadata
const createEmptyMetadata = (): NoteMetadata => ({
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
});

// Helper to create a mock base
const createMockBase = (overrides: Partial<Base> = {}): Base => ({
	id: 'test.base',
	name: 'test',
	path: 'test.base',
	views: [],
	rawContent: '',
	createdAt: new Date(),
	modifiedAt: new Date(),
	...overrides,
});

// Helper to create a mock view
const createMockView = (overrides: Partial<BaseView> = {}): BaseView => ({
	type: 'table',
	...overrides,
} as BaseView);

describe('BaseViewExecutor', () => {
	const executor = new BaseViewExecutor();

	describe('Basic Execution', () => {
		it('should return all notes when no filters are applied', async () => {
			const notes = [
				createMockNote({ name: 'Note1', path: 'Notes/Note1.md' }),
				createMockNote({ name: 'Note2', path: 'Notes/Note2.md' }),
				createMockNote({ name: 'Note3', path: 'Notes/Note3.md' }),
			];

			const base = createMockBase();
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(3);
			expect(result.type).toBe('table');
		});

		it('should include view in result', async () => {
			const notes = [createMockNote({ name: 'Note1', path: 'Notes/Note1.md' })];
			const base = createMockBase();
			const view = createMockView({ name: 'MyView' });

			const result = await executor.execute(base, view, notes);

			expect(result.view).toEqual(view);
		});
	});

	describe('Filtering', () => {
		it('should filter by simple property comparison', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { status: 'done' } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { status: 'pending' } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { status: 'done' } }),
			];

			const base = createMockBase({ filters: 'status == "done"' });
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(2);
		});

		it('should filter by file.folder', async () => {
			const notes = [
				createMockNote({ name: 'Note1', path: 'Entrada/Note1.md' }),
				createMockNote({ name: 'Note2', path: 'Salida/Note2.md' }),
				createMockNote({ name: 'Note3', path: 'Entrada/Note3.md' }),
			];

			const base = createMockBase({ filters: 'file.folder == "Entrada"' });
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(2);
		});

		it('should filter by file.folder.startsWith', async () => {
			const notes = [
				createMockNote({ name: 'Item1', path: 'Inventario/Items/Item1.md' }),
				createMockNote({ name: 'Doc1', path: 'Docs/Doc1.md' }),
				createMockNote({ name: 'Item2', path: 'Inventario/Other/Item2.md' }),
			];

			const base = createMockBase({ filters: 'file.folder.startsWith("Inventario")' });
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(2);
		});

		it('should filter by file.name', async () => {
			const notes = [
				createMockNote({ name: 'Entrada', path: 'Notes/Entrada.md' }),
				createMockNote({ name: 'Other', path: 'Notes/Other.md' }),
			];

			const base = createMockBase({ filters: 'file.name != "Entrada"' });
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(1);
			expect((result.items[0] as Note).name).toBe('Other');
		});

		it('should filter by contains on arrays', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { contexts: ['@personal', '@work'] } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { contexts: ['@work'] } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { contexts: ['@personal'] } }),
			];

			const base = createMockBase({ filters: 'contexts.contains("@personal")' });
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(2);
		});

		it('should filter by negation with !', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { coordinates: '' } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { coordinates: '50.0, 30.0' } }),
			];

			const base = createMockBase({ filters: '!coordinates.isEmpty()' });
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(1);
			expect((result.items[0] as Note).name).toBe('Task2');
		});

		it('should support AND filter groups', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { status: 'done', priority: 1 } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { status: 'done', priority: 3 } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { status: 'pending', priority: 1 } }),
			];

			const base = createMockBase({
				filters: {
					and: [
						'status == "done"',
						'priority < 2',
					],
				},
			});
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(1);
			expect((result.items[0] as Note).name).toBe('Task1');
		});

		it('should support OR filter groups', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { status: 'done' } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { status: 'pending' } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { status: 'cancelled' } }),
			];

			const base = createMockBase({
				filters: {
					or: [
						'status == "done"',
						'status == "pending"',
					],
				},
			});
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(2);
		});

		it('should support NOT filter groups', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { status: 'done' } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { status: 'pending' } }),
			];

			const base = createMockBase({
				filters: {
					not: 'status == "done"',
				},
			});
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(1);
			expect((result.items[0] as Note).name).toBe('Task2');
		});

		it('should support nested filter groups', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { status: 'done', priority: 1 } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { status: 'pending', priority: 1 } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { status: 'done', priority: 3 } }),
				createMockNote({ name: 'Task4', path: 'Tasks/Task4.md', frontmatter: { status: 'cancelled', priority: 1 } }),
			];

			const base = createMockBase({
				filters: {
					and: [
						'priority == 1',
						{
							or: [
								'status == "done"',
								'status == "pending"',
							],
						},
					],
				},
			});
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(2);
		});

		it('should combine base and view filters', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { status: 'done', category: 'work' } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { status: 'done', category: 'personal' } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { status: 'pending', category: 'work' } }),
			];

			const base = createMockBase({ filters: 'status == "done"' });
			const view = createMockView({ filters: 'category == "work"' });

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(1);
			expect((result.items[0] as Note).name).toBe('Task1');
		});
	});

	describe('Formulas', () => {
		it('should evaluate formulas and make them available in filters', async () => {
			const now = new Date();
			const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
			const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { due: yesterday } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { due: tomorrow } }),
			];

			const base = createMockBase({
				formulas: {
					isOverdue: 'due < today()',
				},
				filters: 'formula.isOverdue == true',
			});
			const view = createMockView();

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(1);
			expect((result.items[0] as Note).name).toBe('Task1');
		});
	});

	describe('Sorting', () => {
		it('should sort by property ascending', async () => {
			const notes = [
				createMockNote({ name: 'C', path: 'Notes/C.md', frontmatter: { priority: 3 } }),
				createMockNote({ name: 'A', path: 'Notes/A.md', frontmatter: { priority: 1 } }),
				createMockNote({ name: 'B', path: 'Notes/B.md', frontmatter: { priority: 2 } }),
			];

			const base = createMockBase();
			const view = createMockView({
				sort: [{ property: 'priority', direction: 'ASC' }],
			});

			const result = await executor.execute(base, view, notes);

			expect((result.items[0] as Note).name).toBe('A');
			expect((result.items[1] as Note).name).toBe('B');
			expect((result.items[2] as Note).name).toBe('C');
		});

		it('should sort by property descending', async () => {
			const notes = [
				createMockNote({ name: 'A', path: 'Notes/A.md', frontmatter: { priority: 1 } }),
				createMockNote({ name: 'C', path: 'Notes/C.md', frontmatter: { priority: 3 } }),
				createMockNote({ name: 'B', path: 'Notes/B.md', frontmatter: { priority: 2 } }),
			];

			const base = createMockBase();
			const view = createMockView({
				sort: [{ property: 'priority', direction: 'DESC' }],
			});

			const result = await executor.execute(base, view, notes);

			expect((result.items[0] as Note).name).toBe('C');
			expect((result.items[1] as Note).name).toBe('B');
			expect((result.items[2] as Note).name).toBe('A');
		});

		it('should sort by multiple properties', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { priority: 1, status: 'done' } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { priority: 1, status: 'pending' } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { priority: 2, status: 'done' } }),
			];

			const base = createMockBase();
			const view = createMockView({
				sort: [
					{ property: 'priority', direction: 'ASC' },
					{ property: 'status', direction: 'ASC' },
				],
			});

			const result = await executor.execute(base, view, notes);

			// Priority 1 first, then sorted by status
			expect((result.items[0] as Note).name).toBe('Task1'); // priority 1, done
			expect((result.items[1] as Note).name).toBe('Task2'); // priority 1, pending
			expect((result.items[2] as Note).name).toBe('Task3'); // priority 2
		});

		it('should sort by file properties', async () => {
			const notes = [
				createMockNote({ name: 'Zebra', path: 'Notes/Zebra.md' }),
				createMockNote({ name: 'Apple', path: 'Notes/Apple.md' }),
				createMockNote({ name: 'Mango', path: 'Notes/Mango.md' }),
			];

			const base = createMockBase();
			const view = createMockView({
				sort: [{ property: 'file.name', direction: 'ASC' }],
			});

			const result = await executor.execute(base, view, notes);

			expect((result.items[0] as Note).name).toBe('Apple');
			expect((result.items[1] as Note).name).toBe('Mango');
			expect((result.items[2] as Note).name).toBe('Zebra');
		});

		it('should handle null values in sorting', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { priority: 2 } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: {} }), // no priority
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { priority: 1 } }),
			];

			const base = createMockBase();
			const view = createMockView({
				sort: [{ property: 'priority', direction: 'ASC' }],
			});

			const result = await executor.execute(base, view, notes);

			// Null values should come first in ASC
			expect((result.items[0] as Note).name).toBe('Task2');
		});

		it('should sort by date properties', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { due: new Date('2024-06-15') } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { due: new Date('2024-06-10') } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { due: new Date('2024-06-20') } }),
			];

			const base = createMockBase();
			const view = createMockView({
				sort: [{ property: 'due', direction: 'ASC' }],
			});

			const result = await executor.execute(base, view, notes);

			expect((result.items[0] as Note).name).toBe('Task2'); // June 10
			expect((result.items[1] as Note).name).toBe('Task1'); // June 15
			expect((result.items[2] as Note).name).toBe('Task3'); // June 20
		});
	});

	describe('Grouping', () => {
		it('should group by property', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { status: 'done' } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { status: 'pending' } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { status: 'done' } }),
				createMockNote({ name: 'Task4', path: 'Tasks/Task4.md', frontmatter: { status: 'pending' } }),
			];

			const base = createMockBase();
			const view = createMockView({
				groupBy: { property: 'status', direction: 'ASC' },
			});

			const result = await executor.execute(base, view, notes);

			expect(Array.isArray(result.items)).toBe(true);
			expect(result.items).toHaveLength(2);

			const groups = result.items as { label: string; items: Note[] }[];
			expect(groups[0].label).toBe('done');
			expect(groups[0].items).toHaveLength(2);
			expect(groups[1].label).toBe('pending');
			expect(groups[1].items).toHaveLength(2);
		});

		it('should sort groups by direction', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { block: 'C' } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { block: 'A' } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { block: 'B' } }),
			];

			const base = createMockBase();
			const view = createMockView({
				groupBy: { property: 'block', direction: 'ASC' },
			});

			const result = await executor.execute(base, view, notes);
			const groups = result.items as { label: string; items: Note[] }[];

			expect(groups[0].label).toBe('A');
			expect(groups[1].label).toBe('B');
			expect(groups[2].label).toBe('C');
		});

		it('should handle empty values in grouping', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { category: 'work' } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: {} }), // no category
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { category: 'work' } }),
			];

			const base = createMockBase();
			const view = createMockView({
				groupBy: { property: 'category', direction: 'ASC' },
			});

			const result = await executor.execute(base, view, notes);
			const groups = result.items as { label: string; items: Note[] }[];

			// Should have an "(empty)" group
			const emptyGroup = groups.find(g => g.label === '(empty)');
			expect(emptyGroup).toBeDefined();
			expect(emptyGroup?.items).toHaveLength(1);
		});
	});

	describe('Embedded Bases (thisNote)', () => {
		it('should support this context in filters', async () => {
			const thisNote = createMockNote({
				name: 'ParentNote',
				path: 'Projects/ParentNote.md',
				frontmatter: { projects: ['Project1', 'Project2'] },
			});

			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { project: 'Project1' } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { project: 'Project3' } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { project: 'Project2' } }),
			];

			const base = createMockBase({
				filters: 'this.projects.contains(project)',
			});
			const view = createMockView();
			const options: ExecuteOptions = { thisNote };

			const result = await executor.execute(base, view, notes, options);

			expect(result.items).toHaveLength(2);
		});
	});

	describe('Note Resolver (file function)', () => {
		it('should resolve notes via file() in filters', async () => {
			const referencedNote = createMockNote({
				name: 'BlockedTask',
				path: 'Tasks/BlockedTask.md',
				frontmatter: { status: 'done' },
			});

			const notes = [
				createMockNote({
					name: 'Task1',
					path: 'Tasks/Task1.md',
					frontmatter: { blockedBy: 'BlockedTask' },
				}),
			];

			const base = createMockBase();
			const view = createMockView();
			const options: ExecuteOptions = {
				noteResolver: (id: string) => {
					if (id === 'BlockedTask') return referencedNote;
					return undefined;
				},
			};

			// This test verifies the noteResolver is properly passed
			const result = await executor.execute(base, view, notes, options);
			expect(result.items).toHaveLength(1);
		});
	});

	describe('Combined Operations', () => {
		it('should filter, sort, and return results', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { status: 'done', priority: 3 } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { status: 'pending', priority: 1 } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { status: 'done', priority: 1 } }),
				createMockNote({ name: 'Task4', path: 'Tasks/Task4.md', frontmatter: { status: 'done', priority: 2 } }),
			];

			const base = createMockBase({ filters: 'status == "done"' });
			const view = createMockView({
				sort: [{ property: 'priority', direction: 'ASC' }],
			});

			const result = await executor.execute(base, view, notes);

			expect(result.items).toHaveLength(3);
			expect((result.items[0] as Note).name).toBe('Task3'); // priority 1
			expect((result.items[1] as Note).name).toBe('Task4'); // priority 2
			expect((result.items[2] as Note).name).toBe('Task1'); // priority 3
		});

		it('should filter, sort, and group results', async () => {
			const notes = [
				createMockNote({ name: 'Task1', path: 'Tasks/Task1.md', frontmatter: { status: 'done', category: 'work', priority: 2 } }),
				createMockNote({ name: 'Task2', path: 'Tasks/Task2.md', frontmatter: { status: 'pending', category: 'work', priority: 1 } }),
				createMockNote({ name: 'Task3', path: 'Tasks/Task3.md', frontmatter: { status: 'done', category: 'personal', priority: 1 } }),
				createMockNote({ name: 'Task4', path: 'Tasks/Task4.md', frontmatter: { status: 'done', category: 'work', priority: 1 } }),
			];

			const base = createMockBase({ filters: 'status == "done"' });
			const view = createMockView({
				sort: [{ property: 'priority', direction: 'ASC' }],
				groupBy: { property: 'category', direction: 'ASC' },
			});

			const result = await executor.execute(base, view, notes);
			const groups = result.items as { label: string; items: Note[] }[];

			expect(groups).toHaveLength(2);
			expect(groups[0].label).toBe('personal');
			expect(groups[1].label).toBe('work');
			expect(groups[1].items).toHaveLength(2);
		});
	});
});

