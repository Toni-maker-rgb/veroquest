import { describe, expect, it } from 'vitest';
import { escapeHtml } from '../../../src/shared/utils/escape';
import {
  formatIndexValue, formatLevelBar, formatStreak, groupThousands,
  habitBadges, pluralDays, taskBadges, truncateTitle
} from '../../../src/features/dashboard/format';
import type { DashboardHabitView, DashboardTaskView } from '../../../src/application/queries/types';

const tv = (over: Partial<DashboardTaskView> = {}): DashboardTaskView => ({
  id: 't1', title: 'Задача', status: 'active', priority: 2, difficulty: 1,
  overdue: false, scheduledToday: true, doneToday: false, ...over
});

const hv = (over: Partial<DashboardHabitView> = {}): DashboardHabitView => ({
  id: 'h1', title: 'Вода', scheduledToday: true, completionsToday: 0,
  targetPerDay: 1, doneToday: false, streakCurrent: 0, ...over
});

describe('presentation/format', () => {
  it('escapeHtml: экранирует все пять опасных символов', () => {
    expect(escapeHtml('&<>"\'')).toBe('&amp;&lt;&gt;&quot;&#39;');
  });

  it('escapeHtml: обычный текст не меняется', () => {
    expect(escapeHtml('Пробежать 100 км')).toBe('Пробежать 100 км');
    expect(escapeHtml('')).toBe('');
  });

  it('escapeHtml: обезвреживает теги и обработчики', () => {
    expect(escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(escapeHtml('<img src=x onerror="alert(1)">')).not.toContain('<img');
  });

  it('pluralDays: русские формы', () => {
    expect(pluralDays(1)).toBe('день');
    expect(pluralDays(2)).toBe('дня');
    expect(pluralDays(5)).toBe('дней');
    expect(pluralDays(0)).toBe('дней');
    expect(pluralDays(11)).toBe('дней');
    expect(pluralDays(21)).toBe('день');
    expect(pluralDays(22)).toBe('дня');
    expect(pluralDays(111)).toBe('дней');
  });

  it('groupThousands: разделители разрядов', () => {
    expect(groupThousands(0)).toBe('0');
    expect(groupThousands(999)).toBe('999');
    expect(groupThousands(1000)).toBe('1 000');
    expect(groupThousands(1030)).toBe('1 030');
    expect(groupThousands(1234567)).toBe('1 234 567');
  });

  it('truncateTitle: граница и многоточие', () => {
    expect(truncateTitle('Короткое')).toBe('Короткое');
    expect(truncateTitle('x'.repeat(60))).toBe('x'.repeat(60));
    const long = truncateTitle('x'.repeat(61));
    expect(long.length).toBe(60);
    expect(long.endsWith('…')).toBe(true);
  });

  it('formatLevelBar: точная строка', () => {
    expect(formatLevelBar({ level: 2, currentXp: 50, nextLevelXp: 150, progressPercent: 33 }))
      .toBe('Уровень 2 · 50/150 XP');
  });

  it('formatStreak: точная строка с правильной формой дня', () => {
    expect(formatStreak({ current: 3, best: 7 })).toBe('Серия: 3 дня · рекорд 7');
    expect(formatStreak({ current: 1, best: 1 })).toBe('Серия: 1 день · рекорд 1');
    expect(formatStreak({ current: 0, best: 0 })).toBe('Серия: 0 дней · рекорд 0');
  });

  it('formatIndexValue: точная строка', () => {
    expect(formatIndexValue(1030)).toBe('Индекс 1 030');
    expect(formatIndexValue(1000)).toBe('Индекс 1 000');
  });

  it('taskBadges: приоритет выполнено > просрочено > сегодня', () => {
    expect(taskBadges(tv())).toEqual(['сегодня']);
    expect(taskBadges(tv({ doneToday: true }))).toEqual(['выполнено']);
    expect(taskBadges(tv({ overdue: true }))).toEqual(['просрочено']);
    expect(taskBadges(tv({ scheduledToday: false }))).toEqual([]);
  });

  it('habitBadges: статус и счётчик при цели больше одной', () => {
    expect(habitBadges(hv())).toEqual(['сегодня']);
    expect(habitBadges(hv({ doneToday: true, completionsToday: 1 }))).toEqual(['выполнено']);
    expect(habitBadges(hv({ targetPerDay: 3, completionsToday: 1 }))).toEqual(['сегодня', '1/3']);
    expect(habitBadges(hv({ scheduledToday: false }))).toEqual([]);
  });
});