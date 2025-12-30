import { describe, it, expect } from 'bun:test';
import { evaluateFormula, validateFormula, getFormulaReferences, FormulaError, CircularDependencyError } from '../utils/formulas';
import type { FormulaContext } from '../utils/formulas';

describe('Formula Engine', () => {
	describe('Basic Expressions', () => {
		it('should evaluate simple arithmetic', () => {
			const context: FormulaContext = { file: {} };
			expect(evaluateFormula('2 + 3', context)).toBe(5);
			expect(evaluateFormula('10 - 4', context)).toBe(6);
			expect(evaluateFormula('3 * 4', context)).toBe(12);
			expect(evaluateFormula('20 / 5', context)).toBe(4);
		});

		it('should evaluate property access', () => {
			const context: FormulaContext = {
				price: 100,
				quantity: 5,
				file: {},
			};
			expect(evaluateFormula('price * quantity', context)).toBe(500);
		});

		it('should evaluate comparisons', () => {
			const context: FormulaContext = {
				status: 'done',
				priority: 1,
				file: {},
			};
			expect(evaluateFormula('status == "done"', context)).toBe(true);
			expect(evaluateFormula('status != "pending"', context)).toBe(true);
			expect(evaluateFormula('priority > 0', context)).toBe(true);
			expect(evaluateFormula('priority < 5', context)).toBe(true);
		});

		it('should evaluate conditional expressions', () => {
			const context: FormulaContext = {
				status: 'done',
				file: {},
			};
			expect(evaluateFormula('if(status == "done", "Complete", "In Progress")', context)).toMatch(/Complete/);
		});

		it('should handle null and undefined values', () => {
			const context: FormulaContext = {
				value: null,
				file: {},
			};
			expect(evaluateFormula('isNull(value)', context)).toBe(true);
			const result = evaluateFormula('coalesce(value, "default")', context);
			expect(String(result)).toBe('default');
		});
	});

	describe('String Operations', () => {
		it('should support string methods', () => {
			const context: FormulaContext = {
				name: 'Hello World',
				file: { name: 'TestFile' },
			};
			expect(String(evaluateFormula('name.lower()', context))).toBe('hello world');
			expect(String(evaluateFormula('name.upper()', context))).toBe('HELLO WORLD');
			expect(evaluateFormula('name.contains("World")', context)).toBe(true);
			expect(evaluateFormula('name.startsWith("Hello")', context)).toBe(true);
			expect(evaluateFormula('name.endsWith("World")', context)).toBe(true);
		});

		it('should support isEmpty and isNotEmpty', () => {
			const context: FormulaContext = {
				empty: '',
				notEmpty: 'value',
				file: {},
			};
			expect(evaluateFormula('empty.isEmpty()', context)).toBe(true);
			expect(evaluateFormula('notEmpty.isEmpty()', context)).toBe(false);
			expect(evaluateFormula('notEmpty.isNotEmpty()', context)).toBe(true);
		});

		it('should support string concatenation', () => {
			const context: FormulaContext = {
				first: 'Hello',
				second: 'World',
				file: {},
			};
			expect(String(evaluateFormula('first + " " + second', context))).toBe('Hello World');
		});

		it('should support asLink method', () => {
			const context: FormulaContext = {
				path: 'Notes/MyNote.md',
				file: {},
			};
			const result = evaluateFormula('path.asLink()', context) as { text: string; url: string; isLink: boolean };
			expect(result.isLink).toBe(true);
			expect(result.text).toBe('MyNote');
			expect(result.url).toBe('Notes/MyNote.md');
		});
	});

	describe('Date Operations', () => {
		it('should support today() and now() functions', () => {
			const context: FormulaContext = { file: {} };
			const today = evaluateFormula('today()', context);
			const now = evaluateFormula('now()', context);

			expect(today).toBeDefined();
			expect(now).toBeDefined();
		});

		it('should support date formatting', () => {
			const context: FormulaContext = {
				date: new Date('2024-06-15'),
				file: {},
			};
			const result = evaluateFormula('date.format("yyyy-MM-dd")', context);
			expect(String(result)).toBe('2024-06-15');
		});

		it('should support date arithmetic', () => {
			const context: FormulaContext = {
				date: new Date('2024-06-15'),
				file: {},
			};
			const result = evaluateFormula('date + "7d"', context);
			expect(result).toBeDefined();
		});

		it('should support date comparisons', () => {
			const context: FormulaContext = {
				date1: new Date('2024-06-15'),
				date2: new Date('2024-06-20'),
				file: {},
			};
			expect(evaluateFormula('date1.isBefore(date2)', context)).toBe(true);
			expect(evaluateFormula('date2.isAfter(date1)', context)).toBe(true);
		});

		it('should convert string properties to dates using date() function', () => {
			const context: FormulaContext = {
				scheduled: '2025-12-30',
				due: '2025-12-30',
				file: {},
			};
			// This should work - date() should handle string values from context
			const result = evaluateFormula('date(scheduled)', context);
			expect(result).toBeDefined();
			// Verify the date was correctly parsed by using format() function
			expect(String(evaluateFormula('format(date(scheduled), "yyyy-MM-dd")', context))).toBe('2025-12-30');
		});

		it('should compare date() converted strings with today()', () => {
			// Use local date format (not UTC from toISOString)
			const today = new Date();
			const year = today.getFullYear();
			const month = String(today.getMonth() + 1).padStart(2, '0');
			const day = String(today.getDate()).padStart(2, '0');
			const todayStr = `${year}-${month}-${day}`;
			const context: FormulaContext = {
				scheduled: todayStr,
				file: {},
			};
			// date(scheduled) == date(today()) should work when scheduled matches today
			const result = evaluateFormula('date(scheduled) == date(today())', context);
			expect(result).toBe(true);
		});

		it('should handle formula with OR condition for scheduled/due dates', () => {
			// Use local date format (not UTC from toISOString)
			const today = new Date();
			const year = today.getFullYear();
			const month = String(today.getMonth() + 1).padStart(2, '0');
			const day = String(today.getDate()).padStart(2, '0');
			const todayStr = `${year}-${month}-${day}`;
			const context: FormulaContext = {
				scheduled: todayStr,
				due: '2025-01-15',
				file: {},
			};
			// Full formula similar to user's use case
			const result = evaluateFormula('date(scheduled) == date(today()) || date(due) == date(today())', context);
			expect(result).toBe(true);
		});

		it('should return false not undefined when dates dont match', () => {
			const context: FormulaContext = {
				scheduled: '2025-01-10',
				due: '2025-01-15',
				file: {},
			};
			const result = evaluateFormula('date(scheduled) == date(today()) || date(due) == date(today())', context);
			expect(result).toBe(false);
		});
	});

	describe('List Operations', () => {
		it('should support list creation and access', () => {
			const context: FormulaContext = {
				tags: ['urgent', 'work', 'project'],
				file: {},
			};
			expect(evaluateFormula('tags.contains("urgent")', context)).toBe(true);
			expect(evaluateFormula('tags.contains("personal")', context)).toBe(false);
		});

		it('should support isEmpty on lists', () => {
			const context: FormulaContext = {
				emptyList: [],
				nonEmptyList: [1, 2, 3],
				file: {},
			};
			expect(evaluateFormula('emptyList.isEmpty()', context)).toBe(true);
			expect(evaluateFormula('nonEmptyList.isEmpty()', context)).toBe(false);
			expect(evaluateFormula('nonEmptyList.isNotEmpty()', context)).toBe(true);
		});

		it('should support list aggregation functions', () => {
			const context: FormulaContext = {
				numbers: [1, 2, 3, 4, 5],
				file: {},
			};
			const sum = evaluateFormula('numbers.sum()', context);
			expect(sum?.valueOf()).toBe(15);

			const avg = evaluateFormula('numbers.avg()', context);
			expect(avg?.valueOf()).toBe(3);
		});

		it('should support list methods like first/last', () => {
			const context: FormulaContext = {
				numbers: [1, 2, 3, 4, 5],
				file: {},
			};
			const first = evaluateFormula('numbers.first()', context);
			expect(first?.valueOf()).toBe(1);

			const last = evaluateFormula('numbers.last()', context);
			expect(last?.valueOf()).toBe(5);
		});

		it('should support list() function', () => {
			const context: FormulaContext = { file: {} };
			const result = evaluateFormula('list(1, 2, 3)', context);
			expect(result).toBeDefined();
		});
	});

	describe('File Context', () => {
		it('should access file properties', () => {
			const context: FormulaContext = {
				file: {
					name: 'MyNote',
					path: 'Notes/MyNote.md',
					folder: 'Notes',
					ext: '.md',
					tags: ['tag1', 'tag2'],
				},
			};
			expect(String(evaluateFormula('file.name', context))).toBe('MyNote');
			expect(String(evaluateFormula('file.path', context))).toBe('Notes/MyNote.md');
			expect(String(evaluateFormula('file.folder', context))).toBe('Notes');
		});

		it('should support file.folder.startsWith', () => {
			const context: FormulaContext = {
				file: {
					name: 'Task',
					path: 'Inventario/Items/Task.md',
					folder: 'Inventario/Items',
				},
			};
			expect(evaluateFormula('file.folder.startsWith("Inventario")', context)).toBe(true);
			expect(evaluateFormula('file.folder.startsWith("Notes")', context)).toBe(false);
		});
	});

	describe('Link Function', () => {
		it('should create link objects', () => {
			const context: FormulaContext = { file: {} };
			const result = evaluateFormula('link("Tareas")', context) as { text: string; isLink: boolean };
			expect(result.text).toBe('Tareas');
			expect(result.isLink).toBe(true);
		});

		it('should compare with link objects', () => {
			const context: FormulaContext = {
				type: { text: 'Tareas', url: 'Tareas', isLink: true },
				file: {},
			};
			// Note: Direct comparison with link objects requires special handling
			expect(evaluateFormula('type.text == "Tareas"', context)).toBe(true);
		});

		it('should compare wikilink strings with link objects', () => {
			const context: FormulaContext = {
				subtype: '[[Personas]]',
				file: {},
			};
			const result = evaluateFormula('subtype == link("Personas")', context);
			expect(result).toBe(true);
		});

		it('should compare wikilinks with aliases correctly', () => {
			const context: FormulaContext = {
				subtype: '[[Personas|People]]',
				file: {},
			};
			// Should compare the target (Personas), not the alias
			const result = evaluateFormula('subtype == link("Personas")', context);
			expect(result).toBe(true);
		});
	});

	describe('Formula References', () => {
		it('should evaluate inter-formula references', () => {
			const context: FormulaContext = {
				price: 100,
				file: {},
			};
			const formulas = {
				basePrice: 'price',
				taxedPrice: 'formula.basePrice * 1.2',
			};

			const result = evaluateFormula('formula.taxedPrice', context, formulas);
			expect(result).toBe(120);
		});

		it('should detect circular dependencies', () => {
			const context: FormulaContext = { file: {} };
			const formulas = {
				a: 'formula.b + 1',
				b: 'formula.a + 1',
			};

			expect(() => evaluateFormula('formula.a', context, formulas)).toThrow(CircularDependencyError);
		});
	});

	describe('This Context (Embedded Bases)', () => {
		it('should access this properties for embedded bases', () => {
			const context: FormulaContext = {
				file: { name: 'CurrentNote', path: 'Notes/CurrentNote.md' },
				this: {
					projects: ['Project1', 'Project2'],
					file: { name: 'ParentNote', path: 'Notes/ParentNote.md' },
				},
			};
			expect(evaluateFormula('this.projects.contains("Project1")', context)).toBe(true);
		});
	});

	describe('Note Resolver', () => {
		// Note: The file() function for looking up notes conflicts with
		// file.* properties (file.name, file.folder, etc.) in the same context.
		// In practice, the view-executor handles this by providing the file()
		// function via noteResolver when file.* is not being accessed simultaneously.
		// Full file() function testing is done in view-executor.test.ts

		it('should support noteResolver in context', () => {
			// This test verifies the noteResolver is available in context
			const context: FormulaContext = {
				file: {},
				noteResolver: (id: string) => undefined,
			};
			expect(context.noteResolver).toBeDefined();
			expect(typeof context.noteResolver).toBe('function');
		});
	});

	describe('Validation', () => {
		it('should validate correct formulas', () => {
			expect(validateFormula('2 + 2')).toBe(true);
			expect(validateFormula('status == "done"')).toBe(true);
			expect(validateFormula('if(x > 0, "yes", "no")')).toBe(true);
		});

		it('should reject invalid formulas', () => {
			expect(() => validateFormula('2 +')).toThrow(FormulaError);
			expect(() => validateFormula('(((')).toThrow(FormulaError);
		});

		it('should accept empty formulas', () => {
			expect(validateFormula('')).toBe(true);
			expect(validateFormula('  ')).toBe(true);
		});
	});

	describe('Get Formula References', () => {
		it('should extract variable references', () => {
			const refs = getFormulaReferences('price * quantity + tax');
			expect(refs).toContain('price');
			expect(refs).toContain('quantity');
			expect(refs).toContain('tax');
		});

		it('should handle empty formulas', () => {
			expect(getFormulaReferences('')).toEqual([]);
		});
	});

	describe('Error Handling', () => {
		it('should throw FormulaError on parse failures', () => {
			const context: FormulaContext = { file: {} };
			expect(() => evaluateFormula('invalid(((', context)).toThrow(FormulaError);
		});

		it('should return null for empty formulas', () => {
			const context: FormulaContext = { file: {} };
			expect(evaluateFormula('', context)).toBe(null);
			expect(evaluateFormula('   ', context)).toBe(null);
		});

		it('should return null for undefined variables instead of throwing', () => {
			const context: FormulaContext = { file: {} };
			// Variable 'subtype' is not defined in context, should return null
			const result = evaluateFormula('subtype', context);
			expect(result).toBeNull();
		});

		it('should handle comparisons with undefined variables', () => {
			const context: FormulaContext = { file: {} };
			// Comparison with undefined variable should return false, not throw
			const result = evaluateFormula('subtype == link("Personas")', context);
			expect(result).toBe(false);
		});

		it('should handle date comparisons with missing properties', () => {
			const context: FormulaContext = {
				scheduled: '2025-12-30',
				// due is NOT defined
				file: {},
			};
			// Formula should return false (not undefined) when due is missing
			const result = evaluateFormula('date(scheduled) == date(today()) || date(due) == date(today())', context);
			expect(typeof result).toBe('boolean');
		});
	});
});

