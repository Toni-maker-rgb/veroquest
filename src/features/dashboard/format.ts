import type { ActivityStreak, LevelProgress } from '../../domain/progress/types';
import type { DashboardHabitView, DashboardTaskView } from '../../application/queries/types';

export function pluralDays(n: number): string {
  const abs = Math.abs(Math.trunc(n));
  const last = abs % 10;
  const lastTwo = abs % 100;
  if (last === 1 && lastTwo !== 11) return 'день';
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'дня';
  return 'дней';
}

export function groupThousands(n: number): string {
  const sign = n < 0 ? '-' : '';
  const digits = Math.abs(Math.trunc(n)).toString();
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function truncateTitle(value: string, max = 60): string {
  if (max < 1) return '';
  if (value.length <= max) return value;
  return value.slice(0, max - 1) + '…';
}

export function formatLevelBar(level: LevelProgress): string {
  return 'Уровень ' + level.level + ' · ' + level.currentXp + '/' + level.nextLevelXp + ' XP';
}

export function formatStreak(streak: ActivityStreak): string {
  return 'Серия: ' + streak.current + ' ' + pluralDays(streak.current) + ' · рекорд ' + streak.best;
}

export function formatIndexValue(value: number): string {
  return 'Индекс ' + groupThousands(value);
}

export function taskBadges(task: DashboardTaskView): string[] {
  if (task.doneToday) return ['выполнено'];
  if (task.overdue) return ['просрочено'];
  if (task.scheduledToday) return ['сегодня'];
  return [];
}

export function habitBadges(habit: DashboardHabitView): string[] {
  const out: string[] = [];
  if (habit.doneToday) out.push('выполнено');
  else if (habit.scheduledToday) out.push('сегодня');
  if (habit.targetPerDay > 1) out.push(habit.completionsToday + '/' + habit.targetPerDay);
  return out;
}