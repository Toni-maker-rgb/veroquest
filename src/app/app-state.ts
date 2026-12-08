import type { AppState } from '../domain/types.ts';
import { makeEnvelope, writeRaw, envelopeSync } from '../infrastructure/storage/storage.ts';
import { backupPut } from '../infrastructure/backup/backup.ts';

let state: AppState | null = null;
let dirty = false;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let savingNow = false;
let lastBackupAt = 0;
let lastSavedAt = 0;
let saveMode: 'saved' | 'saving' | 'error' = 'saved';
let lastAlg = '—';

const listeners = new Set<() => void>();
const saveListeners = new Set<() => void>();

export function S(): AppState {
  if (!state) throw new Error('state not initialised');
  return state;
}

export function hasState(): boolean {
  return state !== null;
}

export function setState(next: AppState): void {
  state = next;
  dirty = true;
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function onSaveStatus(fn: () => void): () => void {
  saveListeners.add(fn);
  return () => saveListeners.delete(fn);
}

function emit(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch (e) {
      console.warn('[VQ] listener', e);
    }
  }
}

function emitSave(): void {
  for (const fn of saveListeners) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
}

export function getSaveMode(): 'saved' | 'saving' | 'error' {
  return saveMode;
}

export function getLastSavedAt(): number {
  return lastSavedAt;
}

export function getLastAlg(): string {
  return lastAlg;
}

export function isDirty(): boolean {
  return dirty;
}

export function commit(): void {
  if (!state) return;
  state.meta.updatedAt = Date.now();
  dirty = true;
  saveMode = 'saving';
  emitSave();
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    void persistNow();
  }, 400);
  emit();
}

export function notify(): void {
  emit();
}

export async function persistNow(): Promise<void> {
  if (!state) return;
  if (savingNow) {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      void persistNow();
    }, 300);
    return;
  }
  savingNow = true;
  try {
    const env = await makeEnvelope(state);
    writeRaw(env);
    lastAlg = env.alg;
    dirty = false;
    lastSavedAt = Date.now();
    saveMode = 'saved';
    emitSave();
    if (Date.now() - lastBackupAt > 60000) {
      lastBackupAt = Date.now();
      void backupPut(env);
    }
  } catch {
    saveMode = 'error';
    emitSave();
  }
  savingNow = false;
}

export function flushSync(): void {
  if (!state || !dirty) return;
  try {
    writeRaw(envelopeSync(state));
    dirty = false;
    lastSavedAt = Date.now();
  } catch {
    /* ignore */
  }
}