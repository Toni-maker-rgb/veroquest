import { S, commit } from '../../app/app-state.ts';
import { dayNow, dateStr } from '../time.ts';
import { uid } from '../../security/validation/validation.ts';
import type { Habit } from '../types.ts';
import { L } from '../../ui/i18n.ts';
import { sound, showUndo } from '../../ui/components/feedback.ts';

export function addHabit(emoji: string, name: string): Habit | null {
  const clean = name.trim();
  if (!clean) return null;
  const h: Habit = { id: uid(), emoji: emoji.trim() || '🎯', name: clean, history: {}, updatedAt: Date.now() };
  S().habits.push(h);
  commit();
  sound('task');
  return h;
}

export function toggleHabit(id: string, dayKey: string): void {
  const h = S().habits.find((x) => x.id === id);
  if (!h) return;
  if (h.history[dayKey]) delete h.history[dayKey];
  else {
    h.history[dayKey] = true;
    sound('coin');
  }
  h.updatedAt = Date.now();
  commit();
}

export function removeHabit(id: string): void {
  const s = S();
  const i = s.habits.findIndex((h) => h.id === id);
  if (i < 0) return;
  const rm = s.habits.splice(i, 1)[0];
  s.deleted[rm.id] = Date.now();
  commit();
  sound('tap');
  showUndo(L('Привычка удалена', 'Habit deleted'), () => {
    const cur = S();
    rm.updatedAt = Date.now();
    cur.habits.splice(Math.min(i, cur.habits.length), 0, rm);
    delete cur.deleted[rm.id];
    commit();
  });
}

export function habitStreak(h: Habit): number {
  let d = dayNow();
  if (!h.history[dateStr(d)]) d--;
  let n = 0;
  while (h.history[dateStr(d)]) {
    n++;
    d--;
  }
  return n;
}

export function last7(): number[] {
  const today = dayNow();
  const out: number[] = [];
  for (let i = 6; i >= 0; i--) out.push(today - i);
  return out;
}