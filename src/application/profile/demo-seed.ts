import type { VeroquestDB } from '../../infrastructure/database/db';
import type { Goal } from '../../domain/goal/types';
import type { Habit, HabitLog } from '../../domain/habit/types';
import type { JournalEntry } from '../../domain/journal/types';
import type { ProgressEvent } from '../../domain/progress/types';
import type { Task, TaskEvent } from '../../domain/task/types';

export interface DemoSeedReport {
  tasks: number;
  taskEvents: number;
  progressEvents: number;
  habits: number;
  habitLogs: number;
  goals: number;
  journalEntries: number;
}

const DAY_MS = 86400000;
const CRASH_OFFSETS = [-19, -13, -12];

function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const dayDate = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);
const dayAt = (day: number): string => new Date(day * DAY_MS + 12 * 3600000).toISOString();

export async function seedDemoContent(
  db: VeroquestDB,
  profileId: string,
  language: 'ru' | 'en',
  nowISO: string,
  newId: () => string
): Promise<DemoSeedReport> {
  const today = Math.floor(Date.parse(nowISO) / DAY_MS);
  const en = language === 'en';
  const r = rng(today * 7919 + 13);
  const nowMs = today * DAY_MS + 12 * 3600000;
  const crash = new Set(CRASH_OFFSETS.map((o) => today + o));

  const tasks: Task[] = [];
  const taskEvents: TaskEvent[] = [];
  const awards: ProgressEvent[] = [];

  const taskDefs = [
    { ru: 'Утренняя прогулка 30 минут', en: 'Morning walk 30 minutes', off: -20, done: true },
    { ru: 'Разобрать входящие до нуля', en: 'Inbox to zero', off: -16, done: true },
    { ru: 'Тренировка: база', en: 'Training: basics', off: -12, done: true },
    { ru: 'Глава книги вслух', en: 'Read a chapter aloud', off: -8, done: true },
    { ru: 'Бюджет недели', en: 'Weekly budget', off: -5, done: true },
    { ru: 'Растяжка перед сном', en: 'Evening stretch', off: -3, done: false },
    { ru: 'План завтра за 10 минут', en: '10-minute plan for tomorrow', off: -2, done: false },
    { ru: 'Убрать рабочее место', en: 'Tidy the workspace', off: -1, done: false }
  ];

  for (const def of taskDefs) {
    const diff = ([1, 2, 3] as const)[Math.floor(r() * 3)];
    const prio = ([1, 2, 3] as const)[Math.floor(r() * 3)];
    const id = newId();
    const created = dayAt(def.off - 1);
    const finished = dayAt(def.off);
    tasks.push({
      id,
      profileId,
      title: en ? def.en : def.ru,
      status: def.done ? 'completed' : 'active',
      priority: prio,
      difficulty: diff,
      createdAt: created,
      updatedAt: def.done ? finished : created,
      completedAt: def.done ? finished : undefined
    });
    if (def.done) {
      taskEvents.push({
        id: newId(), profileId, taskId: id,
        type: 'task_completed',
        occurredAt: finished,
        idempotencyKey: 'demo:task:' + id
      });
      awards.push({
        id: newId(), profileId,
        entityType: 'task', entityId: id,
        eventType: 'award',
        points: diff * 20,
        occurredAt: finished,
        idempotencyKey: 'demo:award:' + id
      });
    }
  }

  const habitDefs = [
    { ru: '💧 Вода 2 л', en: '💧 Water 2L', rate: 0.8 },
    { ru: '📖 Чтение', en: '📖 Reading', rate: 0.65 },
    { ru: '🧘 Растяжка', en: '🧘 Stretch', rate: 0.5 }
  ];
  const habits: Habit[] = [];
  const habitLogs: HabitLog[] = [];
  for (const def of habitDefs) {
    const id = newId();
    habits.push({
      id, profileId,
      title: en ? def.en : def.ru,
      frequency: { kind: 'daily' },
      targetPerDay: 1,
      pauses: [],
      createdAt: dayAt(today - 24),
      updatedAt: dayAt(today - 1)
    });
    for (let d = today - 9; d < today; d++) {
      if (crash.has(d)) {
        habitLogs.push({ id: newId(), profileId, habitId: id, localDate: dayDate(d), status: 'missed' });
        continue;
      }
      if (r() < def.rate) {
        habitLogs.push({ id: newId(), profileId, habitId: id, localDate: dayDate(d), status: 'completed', completedAt: dayAt(d) });
      }
    }
  }

  const mkGoal = (ru: string, enTitle: string, cat: Goal['cat'], target: number, unitRu: string, unitEn: string, progress: number, dueIn: number, linked: boolean): Goal => ({
    id: newId(), profileId,
    title: en ? enTitle : ru,
    cat, target,
    unit: en ? unitEn : unitRu,
    progress,
    created: today - 14,
    deadline: today + dueIn,
    status: 'active',
    linked,
    doneAt: 0,
    updatedAt: nowMs
  });
  const goals: Goal[] = [
    mkGoal('Прочитать «Атомные привычки»', 'Read “Atomic Habits”', 'reading', 320, 'страниц', 'pages', 214, 9, true),
    mkGoal('30 дней без сахара', '30 days without sugar', 'health', 30, 'дней', 'days', 12, 18, true),
    mkGoal('Подушка безопасности 50 000 ₽', 'Safety fund 50 000 ₽', 'finance', 50000, '₽', '₽', 32000, 40, false),
    mkGoal('Пробежать 10 км', 'Run 10 km', 'training', 10, 'км', 'km', 6, 25, true)
  ];

  const notes = [
    { off: -22, ru: 'Первая неделя без сахара — тяжелее, чем думал. Но сон стал глубже.', en: 'First week without sugar — harder than I thought. But sleep got deeper.' },
    { off: -15, ru: 'Прочитал главу про привычки-триггеры. Узнал себя в каждом примере.', en: 'Read the chapter on habit triggers. Recognized myself in every example.', linkGoal: 0 },
    { off: -11, ru: 'Пропустил два дня подряд. График показал это честно. Возвращаюсь — без драмы, просто следующий шаг.', en: 'Missed two days in a row. The chart showed it honestly. Coming back — no drama, just the next step.' },
    { off: -3, ru: 'Идея: утренние 15 минут чтения работают лучше вечерних. Переношу.', en: 'Idea: 15 minutes of morning reading beats the evening. Moving it.' }
  ];
  const entries: JournalEntry[] = notes.map((n) => ({
    id: newId(), profileId,
    text: en ? n.en : n.ru,
    localDate: dayDate(today + n.off),
    createdAt: dayAt(today + n.off),
    updatedAt: dayAt(today + n.off),
    mediaIds: [],
    links: n.linkGoal === undefined ? [] : [{ entityType: 'goal', entityId: goals[n.linkGoal].id }]
  }));

  await db.tasks.bulkAdd(tasks);
  await db.taskEvents.bulkAdd(taskEvents);
  await db.progressEvents.bulkAdd(awards);
  await db.habits.bulkAdd(habits);
  await db.habitLogs.bulkAdd(habitLogs);
  await db.goals.bulkAdd(goals);
  await db.journalEntries.bulkAdd(entries);

  return {
    tasks: tasks.length,
    taskEvents: taskEvents.length,
    progressEvents: awards.length,
    habits: habits.length,
    habitLogs: habitLogs.length,
    goals: goals.length,
    journalEntries: entries.length
  };
}