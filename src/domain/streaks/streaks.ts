import { S, commit } from '../../app/app-state.ts';
import { MAX_FREEZES, BREAK_PCT } from '../catalog.ts';
import { dayNow } from '../time.ts';
import { assetDrop } from '../assets/assets.ts';
import type { CatState } from '../types.ts';
import { L } from '../../ui/i18n.ts';
import { toast, sound } from '../../ui/components/feedback.ts';

export function dayWord(n: number): string {
  if (S().lang === 'en') return n === 1 ? 'day' : 'days';
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return 'день';
  if (a >= 2 && a <= 4 && (b < 10 || b >= 20)) return 'дня';
  return 'дней';
}

export function catStreak(c: CatState): number {
  return c.lastDay >= dayNow() - 1 ? c.streak : 0;
}

export function validateStreak(silent = false): void {
  const s = S();
  const today = dayNow();
  const last = s.streak.lastDay;
  if (!last || last >= today - 1) return;
  const missed = today - last - 1;
  if (s.shields > 0) {
    s.shields--;
    s.streak.lastDay = today - 1;
    commit();
    if (!silent) {
      sound('ice');
      setTimeout(() => toast(L('🛡 Щит серии использован!', '🛡 Streak shield used!'), 'ice'), 650);
    }
    return;
  }
  if (s.freezes >= missed) {
    s.freezes -= missed;
    s.streak.lastDay = today - 1;
    s.freezeUsedDay = today;
    s.counters.freezeUsed = true;
    commit();
    if (!silent) {
      sound('ice');
      setTimeout(() => toast(L('🧊 Авто-заморозка! Серия спасена', '🧊 Auto-freeze! Streak saved'), 'ice'), 650);
    }
    return;
  }
  const old = s.streak.n;
  s.streak.n = 0;
  if (old > 0) {
    assetDrop(BREAK_PCT, '', 'break');
    commit();
    if (!silent) {
      sound('crash');
      setTimeout(() => toast(L('💔 Серия прервана', '💔 Streak broken') + ': ' + old + ' ' + dayWord(old), 'error'), 650);
    }
  }
}

export function bumpStreak(): void {
  const s = S();
  const today = dayNow();
  if (s.streak.lastDay === today) return;
  const old = s.streak.n;
  s.streak.n = s.streak.lastDay === today - 1 ? old + 1 : 1;
  s.streak.lastDay = today;
  if (s.streak.n > s.streak.best) s.streak.best = s.streak.n;
  if (s.streak.n === 7 && old !== 7) {
    s.freezes = Math.min(MAX_FREEZES, s.freezes + 1);
    setTimeout(() => toast(L('🔥 Серия 7! +1 заморозка 🧊', '🔥 Streak 7! +1 freeze 🧊'), 'gold'), 1300);
  }
  if (s.streak.n === 30 && old !== 30) {
    s.freezes = Math.min(MAX_FREEZES, s.freezes + 2);
    setTimeout(() => toast(L('🌟 Серия 30! +2 заморозки 🧊', '🌟 Streak 30! +2 freezes 🧊'), 'gold'), 1300);
  }
  commit();
}