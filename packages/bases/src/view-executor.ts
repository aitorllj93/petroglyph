import type { Base, ViewData, IViewExecutor, BaseView, Note, BaseFilter, BaseGroupBy, BaseFilterGroup, BaseSort } from './types';
import { evaluateFormula } from './utils/formulas';


const batch = <T = unknown>(array: T[], size: number): T[][] => {
	const batches: T[][] = [];
	for (let i = 0; i < array.length; i += size) {
		batches.push(array.slice(i, i + size));
	}
	return batches;
};

export class BaseViewExecutor implements IViewExecutor {
  async execute<T = Record<string, unknown>>(base: Base, view: BaseView, notes: Note[]): Promise<ViewData<T>> {

		const filters = [base.filters, view.filters].filter(
			Boolean,
		) as BaseFilter[];

		// batch files in groups of 10 and call readMultipleNotes for each group
		const batchSize = 10;
		// 1: get all files with metadata
		const batches = batch(notes, batchSize);

    const filteredNotes = batches.flatMap((batch) =>
      batch.map((note) =>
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
      items,
    } as ViewData<T>;
  }



	private evaluateFormulas(
		formulas: Record<string, string>,
		note: Note<Record<string, unknown>>,
	) {
		for (const formulaName of Object.keys(formulas)) {
			try {
				const result = evaluateFormula(
					formulas[formulaName] as string,
					{
						...note.frontmatter,
						file: {
              ctime: note.createdAt,
              mtime: note.modifiedAt,
              name: note.name,
              path: note.path,
              ext: '.md',
              tags: note.frontmatter?.tags as string[] || [],
            },
					},
					formulas, // Pass all formulas for inter-formula references
				);
				if (result !== null && result !== undefined) {
					note.frontmatter[formulaName] = result;
				}
			} catch (error) {
				// Log error but continue processing other formulas
				console.warn(`Failed to evaluate formula "${formulaName}":`, error);
			}
		}

		return note;
	}

	private filterNote(
		note: Note<Record<string, unknown>>,
		filters: BaseFilterGroup,
	) {
		return true;
	}

	private sortFiles(files: Note<Record<string, unknown>>[], sort: BaseSort[]) {
		return files;
	}

	private groupFiles(
		files: Note<Record<string, unknown>>[],
		groupBy: BaseGroupBy,
	): {
		label: string;
		items: Note<Record<string, unknown>>[];
	}[] {
		return [
			{
				label: groupBy.property,
				items: files,
			},
		];
	}
}
