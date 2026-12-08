import { S, commit } from '../../app/app-state.ts';
import { dayNow } from '../time.ts';
import { totalTasks, totalNotes } from '../progression/stats.ts';
import type { AchievementDef } from '../types.ts';
import { L } from '../../ui/i18n.ts';
import { toast, sound, confetti } from '../../ui/components/feedback.ts';

export const ACH: AchievementDef[] = [
  { id: 'first', icon: '👣', ru: 'Первый шаг', en: 'First step', dru: 'Выполни задание', den: 'Complete a task', f: (s) => totalTasks(s) >= 1 },
  { id: 't10', icon: '🔟', ru: 'Десятка', en: 'Ten', dru: '10 заданий', den: '10 tasks', f: (s) => totalTasks(s) >= 10 },
  { id: 't50', icon: '🏅', ru: 'Полсотни', en: 'Fifty', dru: '50 заданий', den: '50 tasks', f: (s) => totalTasks(s) >= 50 },
  { id: 't100', icon: '💯', ru: 'Сотня', en: 'Hundred', dru: '100 заданий', den: '100 tasks', f: (s) => totalTasks(s) >= 100 },
  { id: 'rich', icon: '💎', ru: 'Богач', en: 'Rich', dru: 'Накопи 50 🪙', den: 'Hold 50 🪙', f: (s) => s.coins >= 50 },
  { id: 's7', icon: '🔥', ru: 'Неделя', en: 'One week', dru: 'Серия 7 дней', den: '7-day streak', f: (s) => s.streak.best >= 7 },
  { id: 's30', icon: '🌟', ru: 'Месяц', en: 'One month', dru: 'Серия 30 дней', den: '30-day streak', f: (s) => s.streak.best >= 30 },
  { id: 'l5', icon: '⚔️', ru: 'Ветеран', en: 'Veteran', dru: 'Уровень 5', den: 'Reach Lv.5', f: (s) => s.level >= 5 },
  { id: 'l10', icon: '👑', ru: 'Мастер', en: 'Master', dru: 'Уровень 10', den: 'Reach Lv.10', f: (s) => s.level >= 10 },
  { id: 'l15', icon: '🏆', ru: 'Легенда', en: 'Legend', dru: 'Уровень 15', den: 'Reach Lv.15', f: (s) => s.level >= 15 },
  { id: 'q5', icon: '✨', ru: 'Квестоман', en: 'Quest lover', dru: '5 квестов дня', den: '5 daily quests', f: (s) => s.counters.quests >= 5 },
  { id: 'c10', icon: '🎯', ru: 'Испытатель', en: 'Challenger', dru: '10 вызовов', den: '10 challenges', f: (s) => s.counters.challenges >= 10 },
  { id: 'combo', icon: '⚡', ru: 'Комбо', en: 'Combo', dru: '5 заданий за день', den: '5 tasks in a day', f: (s) => s.combo.n >= 5 && s.combo.day === dayNow() },
  { id: 'g1', icon: '🏁', ru: 'Первая цель', en: 'First goal', dru: 'Закрой цель', den: 'Complete a goal', f: (s) => s.counters.goalsDone >= 1 },
  { id: 'g5', icon: '🗻', ru: 'Пять вершин', en: 'Five peaks', dru: '5 целей', den: '5 goals', f: (s) => s.counters.goalsDone >= 5 },
  { id: 'n1', icon: '✎', ru: 'Летописец', en: 'Chronicler', dru: 'Первая заметка', den: 'First note', f: (s) => totalNotes(s) >= 1 },
  { id: 'n10', icon: '📚', ru: 'Архивариус', en: 'Archivist', dru: '10 заметок', den: '10 notes', f: (s) => totalNotes(s) >= 10 },
  { id: 'f1', icon: '🧠', ru: 'Фокус', en: 'Focus', dru: 'Помодоро-сессия', den: 'Finish a focus session', f: (s) => s.counters.focus >= 1 },
  { id: 'f25', icon: '⏳', ru: 'Глубокая работа', en: 'Deep work', dru: '25 сессий', den: '25 sessions', f: (s) => s.counters.focus >= 25 },
  { id: 'bull', icon: '📈', ru: 'Бычий рынок', en: 'Bull market', dru: 'Индекс 1200', den: 'Index hits 1200', f: (s) => s.asset.peak >= 1200 },
  { id: 'phoenix', icon: '🦅', ru: 'Феникс', en: 'Phoenix', dru: 'Вернись к пику после падения', den: 'Recover to peak after a crash', f: (s) => s.asset.crashedEver && s.asset.value >= s.asset.peak },
  { id: 'comeback', icon: '🌅', ru: 'Возвращение', en: 'Comeback', dru: 'Задание после падения', den: 'A task after a crash', f: (s) => s.counters.comeback },
  { id: 'ice', icon: '🧊', ru: 'Лёд', en: 'Ice', dru: 'Используй заморозку', den: 'Use a freeze', f: (s) => s.counters.freezeUsed },
  { id: 'sync1', icon: '🛰', ru: 'Синхронист', en: 'Syncer', dru: 'Первая синхронизация', den: 'First device sync', f: (s) => s.counters.syncs >= 1 },
  { id: 'guardian', icon: '🔐', ru: 'Страж', en: 'Guardian', dru: 'Включи PIN-защиту', den: 'Enable the PIN lock', f: (s) => s.security.pinEver },
  { id: 'photo1', icon: '📷', ru: 'Фотоисторик', en: 'Photo historian', dru: 'Первый фотоотчёт', den: 'First photo report', f: (s) => s.counters.photos >= 1 },
  { id: 'pro', icon: '⭐', ru: 'Патрон', en: 'Patron', dru: 'Активируй Pro', den: 'Activate Pro', f: (s) => !!s.pro }
];

let quiet = false;

export function setAchQuiet(v: boolean): void {
  quiet = v;
}

export function checkAch(): void {
  const s = S();
  for (const a of ACH) {
    if (!s.ach[a.id] && a.f(s)) {
      s.ach[a.id] = Date.now();
      commit();
      if (!quiet) {
        const nm = s.lang === 'en' ? a.en : a.ru;
        setTimeout(() => {
          sound('goal');
          confetti(50);
          toast(L('🏆 Достижение', '🏆 Achievement') + ': ' + a.icon + ' ' + nm, 'gold');
        }, 1100);
      }
    }
  }
}

export function unlockedCount(): number {
  const s = S();
  return ACH.filter((a) => !!s.ach[a.id]).length;
}