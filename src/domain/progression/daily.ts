import { S, commit } from '../../app/app-state.ts';
import { CATS, TASKS, MAX_FREEZES } from '../catalog.ts';
import { dayNow } from '../time.ts';
import { L } from '../../ui/i18n.ts';
import { toast } from '../../ui/components/feedback.ts';

export function ensureQuest(): void {
  const s = S();
  const today = dayNow();
  if (s.quest && s.quest.day === today) return;
  const pool: Array<{ c: (typeof CATS)[number]; id: string }> = [];
  for (const c of CATS) for (const x of TASKS[c]) if (x.min <= s.level) pool.push({ c, id: x.id });
  if (!pool.length) {
    s.quest = null;
    return;
  }
  const p = pool[(today * 101) % pool.length];
  s.quest = { day: today, cat: p.c, id: p.id, done: false };
  commit();
}

export function ensureEvent(): void {
  const s = S();
  const today = dayNow();
  if (s.event && s.event.day === today) return;
  const types: Array<'xp' | 'coins' | 'freeze'> = ['xp', 'coins', 'freeze'];
  const type = types[today % 3];
  s.event = { day: today, type };
  if (type === 'freeze' && s.freezes < MAX_FREEZES) s.freezes++;
  commit();
}

export function loginBonus(): void {
  const s = S();
  const today = dayNow();
  if (s.lastLogin === today) return;
  s.loginStreak = s.lastLogin === today - 1 ? s.loginStreak + 1 : 1;
  s.lastLogin = today;
  const reward = Math.min(6, s.loginStreak);
  s.coins += reward;
  commit();
  setTimeout(() => toast(L('🎁 Бонус за вход', '🎁 Login bonus') + ': +' + reward + ' 🪙', 'gold'), 900);
}

export function ensureDay(d: number) {
  const s = S();
  const key = String(d);
  if (!s.days[key]) {
    s.days[key] = { done: 0, xp: 0, missed: 0, crash: false, mood: null, notes: [], log: [], photos: 0, ts: Date.now() };
  }
  const rec = s.days[key];
  if (!rec.notes) rec.notes = [];
  if (!rec.log) rec.log = [];
  return rec;
}