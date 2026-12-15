import type { LevelProgress } from './types';

export const XP_ALGORITHM_VERSION = 1;
export const MAX_LEVEL = 999;

export function xpToNext(level: number): number {
  return 100 + 50 * (level - 1);
}

export function cumulativeXp(level: number): number {
  return 25 * (level - 1) * (level + 2);
}

export function levelFromXp(totalXp: number): number {
  let l = 1;
  while (l < MAX_LEVEL && totalXp >= cumulativeXp(l + 1)) l++;
  return l;
}

export function levelProgress(totalXp: number): LevelProgress {
  const level = levelFromXp(totalXp);
  const base = cumulativeXp(level);
  const need = xpToNext(level);
  const cur = Math.max(0, totalXp - base);
  return {
    level,
    currentXp: cur,
    nextLevelXp: need,
    progressPercent: Math.min(100, Math.round((cur / need) * 100))
  };
}

/** XP за выполнение задачи: сложность 1..5 → 10..50 XP. Версия алгоритма 1. */
export function taskXp(difficulty: number): number {
  const d = Math.max(1, Math.min(5, Math.round(difficulty)));
  return d * 10;
}

/** XP за выполнение привычки на день: 10 XP за день. Версия алгоритма 1. */
export function habitXp(): number {
  return 10;
}

/** XP за завершённую фокус-сессию: 1 XP за минуту, минимум 5. Версия алгоритма 1. */
export function focusXp(actualSeconds: number): number {
  const minutes = Math.floor(Math.max(0, actualSeconds) / 60);
  return Math.max(5, minutes);
}