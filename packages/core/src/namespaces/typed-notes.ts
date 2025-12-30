import type { ZodType } from 'zod';
import type { Note, INotesNamespace, ITypedNotesNamespace, GetNoteOptions, SearchOptions } from '../types';
import { InvalidFrontmatterError } from '../errors';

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
  async listAll(): Promise<Note<T>[]> {
    const allNotes = await this.notes.listAll();
    const typedNotes: Note<T>[] = [];

    for (const note of allNotes) {
      const validated = this.validateFrontmatter(note.frontmatter, note.path);
      if (validated.success) {
        typedNotes.push({
          ...note,
          frontmatter: validated.data,
        });
      }
      // Notes that don't match the schema are silently filtered out
    }

    return typedNotes;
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
  async search(term: string, options?: SearchOptions): Promise<Note<T>[]> {
    const results = await this.notes.search(term, options);
    const typedNotes: Note<T>[] = [];

    for (const note of results) {
      const validated = this.validateFrontmatter(note.frontmatter, note.path);
      if (validated.success) {
        typedNotes.push({
          ...note,
          frontmatter: validated.data,
        });
      }
    }

    return typedNotes;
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

