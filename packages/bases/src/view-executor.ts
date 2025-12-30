import type { Base, ViewData, IViewExecutor, BaseView, Note, BaseFilter, BaseGroupBy, BaseFilterGroup, BaseSort, ExecuteOptions, NoteResolver } from './types';
import { evaluateFormula, type FormulaContext, type FormulaNoteRef } from './utils/formulas';


const batch = <T = unknown>(array: T[], size: number): T[][] => {
	const batches: T[][] = [];
	for (let i = 0; i < array.length; i += size) {
		batches.push(array.slice(i, i + size));
	}
	return batches;
};

/**
 * Extract folder path from a file path
 */
const extractFolder = (path: string): string => {
	const lastSlash = path.lastIndexOf('/');
	return lastSlash >= 0 ? path.substring(0, lastSlash) : '';
};

/**
 * Preprocess a filter expression to handle special syntax
 * - Converts `!expression` to `not (expression)` for negation
 */
const preprocessFilter = (filter: string): string => {
	let processed = filter.trim();

	// Handle leading negation: !expression -> not (expression)
	if (processed.startsWith('!')) {
		processed = `not (${processed.slice(1)})`;
	}

	return processed;
};

export class BaseViewExecutor implements IViewExecutor {
	// Store options for use in filtering context
	private options: ExecuteOptions = {};
	private formulas: Record<string, string> = {};

	async execute<T = Record<string, unknown>>(
		base: Base,
		view: BaseView,
		notes: Note[],
		options: ExecuteOptions = {}
	): Promise<ViewData<T>> {
		// Store options and formulas for use in filtering
		this.options = options;
		this.formulas = base.formulas || {};

		const filters = [base.filters, view.filters].filter(
			Boolean,
		) as BaseFilter[];

		// batch files in groups of 10 and call readMultipleNotes for each group
		const batchSize = 10;
		// 1: get all files with metadata
		const batches = batch(notes, batchSize);

		const filteredNotes = batches.flatMap((noteBatch) =>
			noteBatch.map((note) =>
				// 2: evaluate virtual properties from the base formulas
				this.evaluateFormulas(base.formulas || {}, note),
			).filter((note) =>
				// 3: filter only the files that match the base filters AND the view filters
				this.filterNote(note, {
					and: filters,
				}),
			)
		);

		// 4: sort the files by the view sort
		const sortedFiles = this.sortFiles(filteredNotes, view.sort || []);

		// 5: group the files by the view groupBy
		const items = view.groupBy
			? this.groupFiles(sortedFiles, view.groupBy)
			: sortedFiles;

		// 6. apply additional custom view logic if needed

		return {
			type: view.type,
			view,
			items,
		} as ViewData<T>;
	}



	/**
	 * Build the formula context for a note
	 */
	private buildFormulaContext(note: Note<Record<string, unknown>>): FormulaContext {
		const context: FormulaContext = {
			...note.frontmatter,
			file: {
				ctime: note.createdAt,
				mtime: note.modifiedAt,
				name: note.name,
				path: note.path,
				folder: extractFolder(note.path),
				ext: '.md',
				tags: note.frontmatter?.tags as string[] || [],
			},
			note: {
				path: note.path,
				name: note.name,
				...note.frontmatter,
			},
		};

		// Add noteResolver if available
		if (this.options.noteResolver) {
			context.noteResolver = this.createFormulaNoteResolver(this.options.noteResolver);
		}

		// Add "this" context for embedded bases
		if (this.options.thisNote) {
			const thisNote = this.options.thisNote;
			context.this = {
				...thisNote.frontmatter,
				file: {
					ctime: thisNote.createdAt,
					mtime: thisNote.modifiedAt,
					name: thisNote.name,
					path: thisNote.path,
					folder: extractFolder(thisNote.path),
					ext: '.md',
					tags: thisNote.frontmatter?.tags as string[] || [],
				},
			};
		}

		return context;
	}

	/**
	 * Create a FormulaNoteRef resolver from a NoteResolver
	 */
	private createFormulaNoteResolver(resolver: NoteResolver): (id: string) => FormulaNoteRef | undefined {
		return (id: string): FormulaNoteRef | undefined => {
			const note = resolver(id);
			if (!note) return undefined;

			return {
				path: note.path,
				name: note.name,
				properties: note.frontmatter,
				file: {
					ctime: note.createdAt,
					mtime: note.modifiedAt,
					name: note.name,
					path: note.path,
					ext: '.md',
					tags: note.frontmatter?.tags as string[] || [],
				},
				asLink: () => ({
					text: note.name,
					url: note.path,
					isLink: true as const,
				}),
			};
		};
	}

	private evaluateFormulas(
		formulas: Record<string, string>,
		note: Note<Record<string, unknown>>,
	) {
		const context = this.buildFormulaContext(note);

		for (const formulaName of Object.keys(formulas)) {
			try {
				const result = evaluateFormula(
					formulas[formulaName] as string,
					context,
					formulas, // Pass all formulas for inter-formula references
				);

				if (result !== null && result !== undefined) {
					note.frontmatter['formula'] = note.frontmatter['formula'] ?? {};
          note.frontmatter[formulaName] = result;
          (note.frontmatter['formula'] as Record<string, unknown>)[formulaName] = result;
				}
			} catch (error) {
				// Log error but continue processing other formulas
				console.warn(`Failed to evaluate formula "${formulaName}":`, error);
			}
		}

		return note;
	}

	/**
	 * Evaluate a single filter expression against a note
	 */
	private evaluateFilterExpression(
		note: Note<Record<string, unknown>>,
		filterExpr: string,
	): boolean {
		try {
			// Preprocess the filter to handle special syntax
			const processed = preprocessFilter(filterExpr);

			// Build context for formula evaluation
			const context = this.buildFormulaContext(note);

			// Don't pass formulas here - they've already been evaluated and stored in frontmatter.formula
			// Passing them again would cause the formula engine to try to re-evaluate them,
			// which fails because frontmatter.formula.X now contains the result (e.g., false) not the formula string
			const result = evaluateFormula(processed, context);

			// Convert result to boolean
			return Boolean(result);
		} catch (error) {
			// Log error and return false (filter fails closed)
			console.warn(`Failed to evaluate filter "${filterExpr}":`, error);
			return false;
		}
	}

	/**
	 * Recursively evaluate a filter or filter group against a note
	 */
	private evaluateFilter(
		note: Note<Record<string, unknown>>,
		filter: BaseFilter,
	): boolean {
		if (typeof filter === 'string') {
			return this.evaluateFilterExpression(note, filter);
		}

		// Filter group - handle and/or/not
		if ('and' in filter) {
			// All filters must pass
			return filter.and.every((f) => this.evaluateFilter(note, f));
		}

		if ('or' in filter) {
			// At least one filter must pass
			return filter.or.some((f) => this.evaluateFilter(note, f));
		}

		if ('not' in filter) {
			// Negate the filter result
			return !this.evaluateFilter(note, filter.not);
		}

		// Unknown filter type - return true
		return true;
	}

	/**
	 * Filter a note against a filter group
	 */
	private filterNote(
		note: Note<Record<string, unknown>>,
		filters: BaseFilterGroup,
	): boolean {
		return this.evaluateFilter(note, filters);
	}

	/**
	 * Get a property value from a note, supporting nested paths like "file.name"
	 */
	private getPropertyValue(
		note: Note<Record<string, unknown>>,
		property: string,
	): unknown {
		// Build the context and evaluate the property as a simple expression
		const context = this.buildFormulaContext(note);

		try {
			// Use the formula engine to resolve the property path
			const result = evaluateFormula(property, context, this.formulas);
			return result;
		} catch {
			// If formula evaluation fails, try direct frontmatter access
			return note.frontmatter[property];
		}
	}

	/**
	 * Compare two values for sorting
	 */
	private compareValues(a: unknown, b: unknown, direction: 'ASC' | 'DESC'): number {
		// Handle null/undefined
		if (a === null || a === undefined) {
			if (b === null || b === undefined) return 0;
			return direction === 'ASC' ? -1 : 1;
		}
		if (b === null || b === undefined) {
			return direction === 'ASC' ? 1 : -1;
		}

		// Unwrap wrapper types if needed
		const aVal = a?.valueOf?.() ?? a;
		const bVal = b?.valueOf?.() ?? b;

		let comparison = 0;

		// Compare based on type
		if (aVal instanceof Date && bVal instanceof Date) {
			comparison = aVal.getTime() - bVal.getTime();
		} else if (typeof aVal === 'number' && typeof bVal === 'number') {
			comparison = aVal - bVal;
		} else if (typeof aVal === 'string' && typeof bVal === 'string') {
			comparison = aVal.localeCompare(bVal);
		} else if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
			comparison = (aVal ? 1 : 0) - (bVal ? 1 : 0);
		} else {
			// Fallback to string comparison
			comparison = String(aVal).localeCompare(String(bVal));
		}

		return direction === 'DESC' ? -comparison : comparison;
	}

	/**
	 * Sort files by multiple sort criteria
	 */
	private sortFiles(
		files: Note<Record<string, unknown>>[],
		sort: BaseSort[],
	): Note<Record<string, unknown>>[] {
		if (sort.length === 0) {
			return files;
		}

		return [...files].sort((a, b) => {
			for (const sortCriteria of sort) {
				const aVal = this.getPropertyValue(a, sortCriteria.property);
				const bVal = this.getPropertyValue(b, sortCriteria.property);

				const comparison = this.compareValues(aVal, bVal, sortCriteria.direction);

				if (comparison !== 0) {
					return comparison;
				}
			}
			return 0;
		});
	}

	/**
	 * Convert a value to a string label for grouping
	 */
	private valueToGroupLabel(value: unknown): string {
		if (value === null || value === undefined) {
			return '(empty)';
		}

		// Unwrap wrapper types
		const unwrapped = value?.valueOf?.() ?? value;

		if (unwrapped instanceof Date) {
			return unwrapped.toISOString().split('T')[0] || '(invalid date)';
		}

		if (Array.isArray(unwrapped)) {
			return unwrapped.length > 0 ? unwrapped.map(String).join(', ') : '(empty)';
		}

		if (typeof unwrapped === 'object' && unwrapped !== null) {
			// Handle link objects
			if ('isLink' in unwrapped && 'text' in unwrapped) {
				return String(unwrapped.text) || '(link)';
			}
			return JSON.stringify(unwrapped);
		}

		return String(unwrapped);
	}

	/**
	 * Group files by a property value
	 */
	private groupFiles(
		files: Note<Record<string, unknown>>[],
		groupBy: BaseGroupBy,
	): {
		label: string;
		items: Note<Record<string, unknown>>[];
	}[] {
		// Create a map for grouping
		const groups = new Map<string, Note<Record<string, unknown>>[]>();
		const groupOrder: string[] = [];

		// Group files by property value
		for (const file of files) {
			const value = this.getPropertyValue(file, groupBy.property);
			const label = this.valueToGroupLabel(value);

			if (!groups.has(label)) {
				groups.set(label, []);
				groupOrder.push(label);
			}
			groups.get(label)!.push(file);
		}

		// Sort groups by label
		groupOrder.sort((a, b) => {
			const comparison = a.localeCompare(b);
			return groupBy.direction === 'DESC' ? -comparison : comparison;
		});

		// Build result array
		return groupOrder.map((label) => ({
			label,
			items: groups.get(label)!,
		}));
	}
}
