import type { AppState } from '../types.ts';

export function totalTasks(s: AppState): number {
  let n = s.counters.legacyTasks || 0;
  for (const k in s.tasks) n += s.tasks[k].total || 0;
  return n;
}

export function totalNotes(s: AppState): number {
  let n = 0;
  for (const k in s.days) n += (s.days[k].notes || []).length;
  return n;
}

export function totalPhotos(s: AppState): number {
  let n = 0;
  for (const k in s.days) n += s.days[k].photos || 0;
  return n;
}

export function activeDays(s: AppState): number {
  let n = 0;
  for (const k in s.days) if (s.days[k].done > 0) n++;
  return n;
}

export function storageKb(s: AppState): string {
  return (JSON.stringify(s).length / 1024).toFixed(1);
}