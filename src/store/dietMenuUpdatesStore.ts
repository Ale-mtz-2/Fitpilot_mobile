import { create } from 'zustand';
import type { ClientDietMenu } from '../types';

interface DietMenuUpdatesState {
  /** The last menu changed outside the Diet tab, e.g. a swap made in a recipe. */
  lastUpdatedMenu: ClientDietMenu | null;
  /** Grows on every publish, so the same menu published twice still counts. */
  version: number;
  publishUpdatedMenu: (menu: ClientDietMenu) => void;
}

// The Diet tab stays mounted under pushed screens; a swap saved there has to
// reach it, or the tab keeps showing the food before the swap until a refresh.
export const useDietMenuUpdatesStore = create<DietMenuUpdatesState>((set) => ({
  lastUpdatedMenu: null,
  version: 0,
  publishUpdatedMenu: (menu) =>
    set((state) => ({ lastUpdatedMenu: menu, version: state.version + 1 })),
}));
