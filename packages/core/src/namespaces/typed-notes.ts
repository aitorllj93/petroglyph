import type { ZodType } from 'zod';
import type {
  Note,
  INotesNamespace,
  ITypedNotesNamespace,
  GetNoteOptions,
  SearchOptions,
  PaginationOptions,
  PaginatedResult,
  NoteSearchResult,
} from '../types';
import { InvalidFrontmatterError } from '@petroglyph/utils/frontmatter';
import { paginateArray } from '../utils';

/**
 * Typed notes namespace that validates frontmatter against a Zod schema
 */
export class TypedNotesNamespace<T> implements ITypedNotesNamespace<T> {
  constructor(
    private readonly notes: INotesNamespace,
    private readonly schema: ZodType<T>
  ) {}

  /**
   * List all notes that match the schema
   */
  async listAll(options?: PaginationOptions): Promise<PaginatedResult<Note<T>>> {
    // Get all notes from parent (without pagination - we'll paginate the filtered result)
    const allNotesResult = await this.notes.listAll();
    const typedNotes: Note<T>[] = [];

    for (const note of allNotesResult.items) {
      const validated = this.validateFrontmatter(note.frontmatter, note.path);
      if (validated.success) {
        typedNotes.push({
          ...note,
          frontmatter: validated.data,
        });
      }
      // Notes that don't match the schema are silently filtered out
    }

    return paginateArray(typedNotes, options);
  }

  /**
   * Get a note by ID, validating against the schema
   */
  async get(id: string, options?: GetNoteOptions): Promise<Note<T>> {
    const note = await this.notes.get(id, options);
    const validated = this.validateFrontmatter(note.frontmatter, note.path);

    if (!validated.success) {
      throw new InvalidFrontmatterError(
        `Frontmatter does not match schema for note: ${note.path}`,
        JSON.stringify(note.frontmatter),
        validated.error
      );
    }

    return {
      ...note,
      frontmatter: validated.data,
    };
  }

  /**
   * Search notes that match the schema
   */
  async search(
    term: string,
    options?: SearchOptions & PaginationOptions
  ): Promise<PaginatedResult<NoteSearchResult<T>>> {
    // Get all search results from parent (without pagination - we'll paginate the filtered result)
    const { offset, limit, cursor, ...searchOptions } = options ?? {};
    const results = await this.notes.search(term, searchOptions);
    const typedResults: NoteSearchResult<T>[] = [];

    for (const result of results.items) {
      const validated = this.validateFrontmatter(
        result.note.frontmatter,
        result.note.path
      );
      if (validated.success) {
        typedResults.push({
          note: {
            ...result.note,
            frontmatter: validated.data,
          },
          score: result.score,
          matches: result.matches,
        });
      }
    }

    return paginateArray(typedResults, { offset, limit, cursor });
  }

  /**
   * Validate frontmatter against the schema
   */
  private validateFrontmatter(
    frontmatter: Record<string, unknown>,
    _notePath: string
  ): { success: true; data: T } | { success: false; error: unknown } {
    const result = this.schema.safeParse(frontmatter);

    if (result.success) {
      return { success: true, data: result.data };
    }

    return { success: false, error: result.error };
  }
}

