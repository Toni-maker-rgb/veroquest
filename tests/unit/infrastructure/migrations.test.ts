import { describe, expect, it } from 'vitest';
import {
  dayToDate, mapLegacyToAchievements, mapLegacyMetadata, mapLegacyProgressEvent,
  mapLegacyToGoals, mapLegacyToHabits, mapLegacyToJournal, mapLegacyToProfile, mapLegacyToTasks
} from '../../../src/infrastructure/migrations/mapper';
import { validateLegacyShape } from '../../../src/infrastructure/migrations/migration';
import type { LegacyAppState } from '../../../src/infrastructure/migrations/legacy-types';

const NOW = '2026-12-13T10:00:00.000Z';
const PID = 'p-legacy';

const state = (): LegacyAppState => ({
  v: 4,
  lang: 'ru',
  name: 'Герой',
  level: 5,
  xp: 420,
  coins: 30,
  onboarded: true,
  demo: false,
  created: 20000,
  prefs: { theme: 'oled' },
  meta: { deviceId: PID, updatedAt: 1767225600000, appVersion: '4.0.0' },
  goals: [
    { id: 'g1', cat: 'training', target: 100, unit: 'км', progress: 40, created: 1767225600000, deadline: 1798761600000, status: 'active', linked: false, doneAt: 0, updatedAt: 1767225600000 },
    { cat: 'reading', target: 30, unit: 'книг', progress: 30, status: 'done', doneAt: 1767300000000 }
  ],
  habits: [
    { id: 'h1', name: 'Вода', emoji: '💧', history: { '20001': true, '20002': true, '20003': false } },
    { name: 'Чтение', history: { '20005': true } }
  ],
  days: {
    '20001': { notes: [{ id: 'n1', text: 'Первая заметка', ts: 1767225600000 }] },
    '20002': { notes: [{ text: 'Вторая', ts: 1767300000000 }, { text: '   ' }] }
  },
  ach: { 'first-step': 1767225600000, 'streak-7': { at: 1767300000000 }, 'unknown-code': 123 }
});

describe('migration mapper', () => {
  it('dayToDate конвертирует номер дня в YYYY-MM-DD', () => {
    expect(dayToDate(0)).toBe('1970-01-01');
    expect(dayToDate(20000)).toBe('2024-10-04');
    expect(dayToDate(NaN)).toBe('1970-01-01');
  });

  it('profile: дефолты, тема, язык', () => {
    const p = mapLegacyToProfile(state(), PID, NOW);
    expect(p.id).toBe(PID);
    expect(p.name).toBe('Герой');
    expect(p.settings.theme).toBe('oled');
    expect(p.settings.language).toBe('ru');
    expect(p.settings.weekStartsOn).toBe(1);
    expect(p.isDemo).toBe(false);
  });

  it('profile: пустое имя заменяется, theme=default→dark', () => {
    const empty = mapLegacyToProfile({ ...state(), name: '   ' }, PID, NOW);
    expect(empty.name).toBe('Герой');
    const def = mapLegacyToProfile({ ...state(), prefs: { theme: 'default' } }, PID, NOW);
    expect(def.settings.theme).toBe('dark');
  });

  it('goals: добавляет заголовок, отбрасывает невалидные cat', () => {
    const goals = mapLegacyToGoals(state(), PID, NOW);
    expect(goals.length).toBe(2);
    expect(goals[0].id).toBe('g1');
    expect(goals[0].cat).toBe('training');
    expect(goals[1].id).toBe(PID + ':g1');
    expect(goals[1].title).toBe('Цель 2');
    expect(goals[1].cat).toBe('reading');
    expect(goals[1].status).toBe('done');
  });

  it('goals: невалидный cat → life', () => {
    const goals = mapLegacyToGoals({ goals: [{ cat: 'weird', target: 10 }] }, PID, NOW);
    expect(goals[0].cat).toBe('life');
  });

  it('habits + logs: история преобразуется в HabitLog', () => {
    const { habits, logs } = mapLegacyToHabits(state(), PID, NOW);
    expect(habits.length).toBe(2);
    expect(habits[0].frequency).toEqual({ kind: 'daily' });
    expect(habits[0].title).toBe('Вода');
    expect(logs.length).toBe(3);
    expect(logs.every((l) => l.status === 'completed')).toBe(true);
    expect(logs.every((l) => l.profileId === PID)).toBe(true);
  });

  it('habits: без имени — пропускается', () => {
    const { habits } = mapLegacyToHabits({ habits: [{ id: 'x' }, { name: '   ' }] }, PID, NOW);
    expect(habits.length).toBe(0);
  });

  it('tasks: legacy-объект → Task[]', () => {
    const tasks = mapLegacyToTasks({ tasks: { a: { title: 'A', completed: true }, b: { title: 'B' } } }, PID, NOW);
    expect(tasks.length).toBe(2);
    const done = tasks.find((t) => t.status === 'completed');
    expect(done?.title).toBe('A');
    expect(done?.priority).toBe(2);
  });

  it('achievements: алиасы, неизвестные коды отбрасываются', () => {
    const ach = mapLegacyToAchievements(state(), PID, NOW);
    const codes = ach.map((a) => a.achievementCode).sort();
    expect(codes).toEqual(['first-step', 'streak-7']);
    expect(ach[0].profileId).toBe(PID);
  });

  it('journal: заметки из days, пустые пропускаются', () => {
    const j = mapLegacyToJournal(state(), PID, NOW);
    expect(j.length).toBe(2);
    expect(j[0].text).toBe('Первая заметка');
    expect(j[0].mediaIds).toEqual([]);
    expect(j[0].links).toEqual([]);
    expect(j[1].text).toBe('Вторая');
  });

  it('progressEvent: xp > 0 даёт событие с идемпотентным ключом', () => {
    const ev = mapLegacyProgressEvent(state(), PID, NOW);
    expect(ev).not.toBeNull();
    expect(ev?.points).toBe(420);
    expect(ev?.idempotencyKey).toBe('legacy:xp:' + PID);
    expect(mapLegacyProgressEvent({ xp: 0 }, PID, NOW)).toBeNull();
    expect(mapLegacyProgressEvent({}, PID, NOW)).toBeNull();
  });

  it('metadata: агрегаты сохраняются как JSON', () => {
    const m = mapLegacyMetadata(state(), NOW);
    expect(m.key).toBe('legacy-import');
    const parsed = JSON.parse(m.value);
    expect(parsed.level).toBe(5);
    expect(parsed.coins).toBe(30);
    expect(parsed.onboarded).toBe(true);
  });

  it('validateLegacyShape: отклоняет не-объекты', () => {
    expect(() => validateLegacyShape(null)).toThrow();
    expect(() => validateLegacyShape([])).toThrow();
    expect(() => validateLegacyShape('x')).toThrow();
    expect(validateLegacyShape({ v: 4 })).toEqual({ v: 4 });
  });

  it('полный пример даёт детерминированный результат', () => {
    const a = mapLegacyToProfile(state(), PID, NOW);
    const b = mapLegacyToProfile(state(), PID, NOW);
    expect(a).toEqual(b);
  });
});
