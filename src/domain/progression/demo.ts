import { S, commit } from '../../app/app-state.ts';
import { CATS, TASKS, MISS_PCT } from '../catalog.ts';
import { dayNow, dateStr, dateOf } from '../time.ts';
import { rng, uid } from '../../security/validation/validation.ts';
import { assetAdd, assetDrop } from '../assets/assets.ts';
import { levelLoop } from './progression.ts';
import { ensureDay } from './daily.ts';
import { taskName } from '../tasks/tasks.ts';
import type { CategoryId, Goal, Habit } from '../types.ts';

export function seedDemo(): void {
  const s = S();
  const today = dayNow();
  const r = rng(today * 7919 + 13);
  s.demo = true;
  s.created = today - 24;
  s.asset.lastProcessed = today - 1;
  s.asset.started = true;
  s.asset.series = [];
  s.asset.feed = [];
  s.asset.value = 1000;
  s.asset.peak = 1000;
  s.days = {};

  const crashDays = new Set([today - 19, today - 13, today - 12]);
  const pool: Array<{ c: CategoryId; id: string }> = [];
  for (const c of CATS) for (const x of TASKS[c]) if (x.diff <= 3) pool.push({ c, id: x.id });

  let totalXp = 0;
  for (let d = today - 24; d < today; d++) {
    if (crashDays.has(d)) {
      ensureDay(d).crash = true;
      assetDrop(MISS_PCT, '', 'crash', d);
      continue;
    }
    if (r() < 0.24) continue;
    const n = 2 + Math.floor(r() * 3);
    const day = ensureDay(d);
    for (let i = 0; i < n; i++) {
      const p = pool[Math.floor(r() * pool.length)];
      const x = TASKS[p.c].find((t) => t.id === p.id);
      if (!x) continue;
      totalXp += x.xp;
      const rec = s.tasks[x.id] || (s.tasks[x.id] = { lastDay: 0, total: 0 });
      rec.total++;
      rec.lastDay = d;
      s.cats[p.c].done++;
      day.done++;
      day.xp += x.xp;
      day.log.push({ n: taskName(x), c: p.c, x: x.xp });
      assetAdd(x.asset, taskName(x), 'up', d);
    }
    if (r() < 0.4) day.mood = 1 + Math.floor(r() * 4);
  }

  s.xp = totalXp;
  levelLoop();
  s.coins = 23;
  s.freezes = 1;
  s.streak = { n: 4, best: 9, lastDay: today - 1 };
  s.lastLogin = today - 1;
  s.loginStreak = 4;
  s.counters.challenges = 38;
  s.counters.quests = 3;
  s.counters.focus = 6;
  s.counters.focusMin = 150;
  for (const c of CATS) {
    s.cats[c].streak = 1 + Math.floor(r() * 4);
    s.cats[c].lastDay = today - 1;
    s.cats[c].cp = Math.floor(r() * 9);
  }

  const notesRu: Array<[number, string]> = [
    [today - 22, 'Первая неделя без сахара — тяжелее, чем думал. Но сон стал глубже.'],
    [today - 15, 'Прочитал главу про привычки-триггеры. Узнал себя в каждом примере.'],
    [today - 11, 'Пропустил два дня подряд. График показал это честно. Возвращаюсь — без драмы, просто следующий шаг.'],
    [today - 3, 'Идея: утренние 15 минут чтения работают лучше вечерних. Переношу.']
  ];
  const notesEn: Array<[number, string]> = [
    [today - 22, 'First week without sugar — harder than I thought. But sleep got deeper.'],
    [today - 15, 'Read the chapter on habit triggers. Recognized myself in every example.'],
    [today - 11, 'Missed two days in a row. The chart showed it honestly. Coming back — no drama, just the next step.'],
    [today - 3, 'Idea: 15 minutes of morning reading beats the evening. Moving it.']
  ];
  for (const [d, txt] of s.lang === 'en' ? notesEn : notesRu) {
    ensureDay(d).notes.push({ id: uid(), text: txt, ts: dateOf(d).getTime() + 68400000 });
  }

  const mkGoal = (title: string, cat: CategoryId, target: number, unit: string, progress: number, dueIn: number, linked: boolean): Goal => ({
    id: uid(),
    title,
    cat,
    target,
    unit,
    progress,
    created: today - 14,
    deadline: today + dueIn,
    status: 'active',
    linked,
    doneAt: 0,
    updatedAt: Date.now()
  });
  s.goals = [
    mkGoal(s.lang === 'en' ? 'Read “Atomic Habits”' : 'Прочитать «Атомные привычки»', 'reading', 320, s.lang === 'en' ? 'pages' : 'страниц', 214, 9, true),
    mkGoal(s.lang === 'en' ? '30 days without sugar' : '30 дней без сахара', 'health', 30, s.lang === 'en' ? 'days' : 'дней', 12, 18, true),
    mkGoal(s.lang === 'en' ? 'Safety fund 50 000 ₽' : 'Подушка безопасности 50 000 ₽', 'finance', 50000, '₽', 32000, 40, false),
    mkGoal(s.lang === 'en' ? 'Run 10 km' : 'Пробежать 10 км', 'training', 10, s.lang === 'en' ? 'km' : 'км', 6, 25, true)
  ];

  const mkHabit = (emoji: string, name: string, rate: number): Habit => {
    const h: Habit = { id: uid(), emoji, name, history: {} };
    for (let d = today - 9; d < today; d++) if (r() < rate) h.history[dateStr(d)] = true;
    return h;
  };
  s.habits = [
    mkHabit('💧', s.lang === 'en' ? 'Water 2L' : 'Вода 2 л', 0.8),
    mkHabit('📖', s.lang === 'en' ? 'Reading' : 'Чтение', 0.65),
    mkHabit('🧘', s.lang === 'en' ? 'Stretch' : 'Растяжка', 0.5)
  ];

  s.asset.feed = s.asset.feed.slice(0, 30);
  commit();
}