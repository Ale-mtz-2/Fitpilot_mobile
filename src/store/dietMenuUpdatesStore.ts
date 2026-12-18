import { create } from 'zustand';
import type { ClientDietMenu } from '../types';

interface DietMenuUpdatesState {
  /** The last menu changed outside the Diet tab, e.g. a swap made in a recipe. */
  lastUpdatedMenu: ClientDietMenu | null;
  /** Grows on every publish, so the same menu published twice still counts. */
  version: number;
  publishUpdatedMenu: (menu: ClientDietMenu) => void;
  /** Grows when the day's menu changed in a way only a reload shows. */
  refreshVersion: number;
  /** E.g. the assistant chose another menu for a day. */
  requestRefresh: () => void;
}

// The Diet tab stays mounted under pushed screens; a swap saved there has to
// reach it, or the tab keeps showing the food before the swap until a refresh.
export const useDietMenuUpdatesStore = create<DietMenuUpdatesState>((set) => ({
  lastUpdatedMenu: null,
  version: 0,
  publishUpdatedMenu: (menu) =>
    set((state) => ({ lastUpdatedMenu: menu, version: state.version + 1 })),
  refreshVersion: 0,
  requestRefresh: () => set((state) => ({ refreshVersion: state.refreshVersion + 1 })),
}));
