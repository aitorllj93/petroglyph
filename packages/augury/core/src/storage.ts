import type { ICave, ITypedNotesNamespace, Note, NoteFilter } from "@petroglyph/core";
import type { ZodType } from "zod";

import type { Storage as IStorage, Logger } from './types';

export type StorageOptions<T = Record<string, unknown>> = {
  feedFolder: string;
  staticFolder: string;
  discriminator: NoteFilter<T>;
  schema?: ZodType<T>;
  ttl?: number;
}

export type LoggerOptions = {
  verbose?: boolean;
}

type WithSync<T> = T & {
  last_synced?: string;
};

export type WithFeeds<T> = T & WithSync<T> & {
  feeds?: string[];
};

export class Storage<T = Record<string, unknown>> implements IStorage<WithFeeds<T>> {

  private readonly notes: ITypedNotesNamespace<WithFeeds<T>>;

  private readonly staticNotesFilter: NoteFilter<WithFeeds<T>>;
  private readonly feedNotesFilter: NoteFilter<WithFeeds<T>>;

  constructor(
    private readonly cave: ICave,
    private readonly logger: Logger,
    private readonly options: StorageOptions<WithFeeds<T>>
  ) {
    this.notes = this.cave.notes.typed<WithFeeds<T>>(this.options.schema, {
      parseSchema: true,
      discriminator: this.options.discriminator,
    });

    this.staticNotesFilter = {
      and: [
        {
          path: this.options.staticFolder,
        },
        {
          not: {
            path: this.options.feedFolder,
          }
        }
      ]
    };

    this.feedNotesFilter = {
      path: this.options.feedFolder,
    };
  }

  async getStaticNotes(): Promise<Note<WithFeeds<T>>[]> {
    const notes = await this.notes.filter(this.staticNotesFilter);

    return notes;
  }

  async addStaticNote(note: Note<WithFeeds<T>>): Promise<void> {
    const id = this.getStaticNoteId(note);
    const existingNote = await this.notes.get(id).catch(() => undefined);

    if (existingNote) {
      await this.cave.notes.update(id, note.content, {
        ...existingNote.frontmatter,
        ...note.frontmatter,
        last_synced: new Date().toISOString(),
      });

      return;
    }
    await this.cave.notes.create(id, note.content, {
      ...note.frontmatter,
      last_synced: new Date().toISOString(),
    });
  }

  async updateStaticNote(note: Note<WithFeeds<T>>): Promise<void> {
    const id = this.getStaticNoteId(note);

    await this.cave.notes.update(id, note.content, {
      ...note.frontmatter,
      last_synced: new Date().toISOString(),
    });
  }

  async getFeedNotes(feeds?: string[], expired?: boolean): Promise<Note<WithFeeds<T>>[]> {
    const notes = await this.notes.filter(this.feedNotesFilter);

    return notes.filter((note) => {
      const inFeeds = feeds ? note.frontmatter.feeds?.some((feed) => feeds.includes(feed)) : true;

      if (expired) {
        const lastSynced = new Date(note.frontmatter.last_synced ?? 0);
        const now = new Date();
        const diff = now.getTime() - lastSynced.getTime();
        return diff > (this.options.ttl ?? 0);
      } else {
        return inFeeds;
      }
    });
  }

  async addFeedNote(note: Note<WithFeeds<T>>): Promise<void> {
    const id = this.getFeedNoteId(note);
    const existingNote = await this.notes.get(id).catch(() => undefined);

    if (existingNote) {
      const feeds = [...(existingNote.frontmatter.feeds ?? []), ...(note.frontmatter.feeds ?? [])];
      await this.cave.notes.update(id, note.content, {
        ...existingNote.frontmatter,
        ...note.frontmatter,
        feeds,
        last_synced: new Date().toISOString(),
      });
      return;
    }

    await this.cave.notes.create(id, note.content, note.frontmatter);
  }

  async removeFeedNote(note: Note<WithFeeds<T>>): Promise<void> {
    const id = this.getFeedNoteId(note);
    const existingNote = await this.notes.get(id);

    if (!existingNote) {
      return;
    }

    const shouldDeleteNote = note.frontmatter.feeds && note.frontmatter.feeds?.length === 0;

    if (shouldDeleteNote) {
      await this.cave.notes.delete(id);
    } else {
      await this.cave.notes.update(id, note.content, {
        ...note.frontmatter,
        last_synced: new Date().toISOString(),
      });
    }
  }

  async updateFeedNote(note: Note<WithFeeds<T>>): Promise<void> {
    return this.addFeedNote(note);
  }

  async cleanupFeeds(feeds: string[]): Promise<void> {
    const notes = await this.getFeedNotes(feeds);

    for (const note of notes) {
      note.frontmatter.feeds = note.frontmatter.feeds?.filter((feed) => !feeds.includes(feed));
      note.frontmatter.last_synced = new Date().toISOString();
      await this.removeFeedNote(note);
    }
  }

  async cleanupDanglingFeeds(): Promise<void> {
    const notes = await this.getFeedNotes();
    for (const note of notes) {
      if (note.frontmatter.feeds && note.frontmatter.feeds?.length === 0) {
        await this.removeFeedNote(note);
      }
    }
  }

  private getFeedNoteId(note: Note<WithFeeds<T>>): string {
    const feedFolderWithoutLeadingSlash = this.options.feedFolder.replace(/^\//, '');
    return note.id.startsWith(feedFolderWithoutLeadingSlash) ?
      note.id :
      `${feedFolderWithoutLeadingSlash}/${note.id}`;
  }

  private getStaticNoteId(note: Note<WithFeeds<T>>): string {
    const staticFolderWithoutLeadingSlash = this.options.staticFolder.replace(/^\//, '');
    return note.id.startsWith(staticFolderWithoutLeadingSlash) ?
      note.id :
      `${staticFolderWithoutLeadingSlash}/${note.id}`;
  }
}

export const createStorage = <T = Record<string, unknown>>(
  cave: ICave,
  logger: Logger,
  options: StorageOptions<WithFeeds<T>>
): Storage<WithFeeds<T>> => {
  return new Storage<WithFeeds<T>>(cave, logger, options);
};
