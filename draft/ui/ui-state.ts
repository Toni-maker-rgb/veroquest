import type { CategoryId, DrawerState, ModalState, PhotoRecord } from '../domain/types.ts';

export interface SavedView { id: string; name: string; filter: string; sort: string; query: string }

export interface UiState {
  monthOffset: number;
  drawer: DrawerState | null;
  modal: ModalState | null;
  editNote: string | null;
  noteDraft: string;
  noteQuery: string;
  gQuery: string;
  photoCap: string;
  lightbox: PhotoRecord | null;
  locked: boolean;
  lockErr: boolean;
  syncCode: string;
  syncBusy: boolean;
  assetsHow: boolean;
  dragGoal: string | null;
  bulk: boolean;
  selected: Record<string, boolean>;
  views: SavedView[];
  prevCoins: number;
  pendingToasts: Array<[string, string]>;
  ob: { step: number; name: string; cats: CategoryId[]; pledge: boolean };
  insightsWindow: 90 | 365;
  cmdk: boolean;
  cmdkQuery: string;
  cmdkIndex: number;
}

const ui: UiState = {
  monthOffset: 0,
  drawer: null,
  modal: null,
  editNote: null,
  noteDraft: '',
  noteQuery: '',
  gQuery: '',
  photoCap: '',
  lightbox: null,
  locked: false,
  lockErr: false,
  syncCode: '',
  syncBusy: false,
  assetsHow: false,
  dragGoal: null,
  bulk: false,
  selected: {},
  views: [],
  prevCoins: 0,
  pendingToasts: [],
  ob: { step: 1, name: '', cats: [], pledge: false },
  insightsWindow: 365,
  cmdk: false,
  cmdkQuery: '',
  cmdkIndex: 0
};

export function getUi(): UiState {
  return ui;
}

export function closeOverlays(): void {
  ui.drawer = null;
  ui.modal = null;
  ui.lightbox = null;
  ui.editNote = null;
}

export function selectedIds(): string[] {
  return Object.keys(ui.selected).filter((k) => ui.selected[k]);
}

export function clearSelection(): void {
  ui.selected = {};
}