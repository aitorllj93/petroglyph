import type { CreateAdapterFn } from '@petroglyph/augury-core';

import { createTvClient } from './client';
import type { TvAdapterClient, TVAdapterConfig, TVAdapterConfigInput, TVAdapterData } from './core/types';

export type { TVAdapterConfig, TVAdapterData };

export const createTVAdapter: CreateAdapterFn<TVAdapterConfigInput, TVAdapterData> = (
  configInput: TVAdapterConfigInput
) => {
  let client: TvAdapterClient;

  return {
    name: 'augury-tv',
    onInitialize: async (context) => {
      client = client ?? createTvClient(configInput, context);
      await client.discover(true);
    },
    onNoteAdded: async (note) => {
      // TODO: Reconcile new note and generate content-based feeds
      console.log('onNoteAdded', note);
    },
    onNoteUpdated: async (note) => {
      // TODO: Reconcile updated note and generate content-based feeds
      console.log('onNoteUpdated', note);
    },
    onNoteDeleted: async (note) => {
      // TODO: Remove note from feeds and delete content-based feeds
      console.log('onNoteDeleted', note);
    },
    onDestroy: async () => {
      return client.destroy();
    },
  }
}
