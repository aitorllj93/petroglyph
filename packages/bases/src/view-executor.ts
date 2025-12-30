import type { Base, ViewData, IViewExecutor, BaseView } from './types';

export class BaseViewExecutor implements IViewExecutor {
  async execute<T = Record<string, unknown>>(base: Base, view: BaseView): Promise<ViewData<T>> {
    return { type: view.type, view, items: [] };
  }
}
