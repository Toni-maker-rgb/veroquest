import type { VeroquestDB } from '../../infrastructure/database/db';
import type { Task, TaskEvent } from '../../domain/task/types';
import { countsAsMissed, isScheduledOn as taskScheduledOn } from '../../domain/task/task';
import { completionsOn, habitStreak, isScheduledOn as habitScheduledOn } from '../../domain/habit/habit';
import { totalXp } from '../../domain/progress/events';
import { levelProgress } from '../../domain/progress/xp';
import { activityStreak } from '../../domain/progress/streak';
import { computeIndex } from '../../domain/progress/index-engine';
import { localDateInZone } from '../../shared/utils/time';
import type { DashboardHabitView, DashboardTaskView, DashboardView } from './types';

const HIDDEN_TASK_STATUSES = ['cancelled', 'archived'];

function taskDoneToday(task: Task, events: TaskEvent[], today: string, timeZone: string): boolean {
  const mine = events.filter((e) => e.taskId === task.id);
  if (task.recurrence) {
    const base = 'task:' + task.id + ':' + today;
    const reversed = new Set(
      mine.filter((e) => e.type === 'task_completion_reversed' && e.reversalOf).map((e) => e.reversalOf as string)
    );
    return mine.some((e) =>
      e.type === 'task_completed' &&
      (e.idempotencyKey === base || e.idempotencyKey.startsWith(base + '#')) &&
      !reversed.has(e.id)
    );
  }
  if (task.status !== 'completed' || !task.completedAt) return false;
  return localDateInZone(task.completedAt, timeZone) === today;
}

function taskScheduledToday(task: Task, today: string): boolean {
  if (!task.recurrence) return task.status === 'active';
  return taskScheduledOn(task.recurrence, task.createdAt.slice(0, 10), today);
}

export async function buildDashboard(
  db: VeroquestDB,
  profileId: string,
  nowISO: string
): Promise<DashboardView> {
  const profile = await db.profiles.get(profileId);
  if (!profile) throw new Error('Unknown profile');

  const timeZone = profile.settings.timezone;
  const today = localDateInZone(nowISO, timeZone);

  const tasks = await db.tasks.where('profileId').equals(profileId).toArray();
  const taskEvents = await db.taskEvents.where('profileId').equals(profileId).toArray();
  const habits = await db.habits.where('profileId').equals(profileId).toArray();
  const habitLogs = await db.habitLogs.where('profileId').equals(profileId).toArray();
  const progress = await db.progressEvents.where('profileId').equals(profileId).toArray();

  const taskViews: DashboardTaskView[] = tasks
    .filter((t) => !HIDDEN_TASK_STATUSES.includes(t.status))
    .map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      difficulty: t.difficulty,
      overdue: countsAsMissed(t, today),
      scheduledToday: taskScheduledToday(t, today),
      doneToday: taskDoneToday(t, taskEvents, today, timeZone)
    }))
    .sort((a, b) => {
      if (a.doneToday !== b.doneToday) return a.doneToday ? 1 : -1;
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });

  const habitViews: DashboardHabitView[] = habits
    .filter((h) => !h.archivedAt)
    .map((h) => {
      const done = completionsOn(habitLogs, h.id, today);
      return {
        id: h.id,
        title: h.title,
        scheduledToday: habitScheduledOn(h.frequency, today),
        completionsToday: done,
        targetPerDay: h.targetPerDay,
        doneToday: done >= h.targetPerDay,
        streakCurrent: habitStreak(habitLogs, h, today).current
      };
    })
    .sort((a, b) => (a.title === b.title ? (a.id < b.id ? -1 : 1) : a.title.localeCompare(b.title)));

  const xp = totalXp(progress);
  const startDate = profile.createdAt.slice(0, 10);

  return {
    profileId,
    profileName: profile.name,
    localDate: today,
    totalXp: xp,
    level: levelProgress(xp),
    streak: activityStreak(progress, today, timeZone),
    indexValue: computeIndex(progress, startDate, today, timeZone).value,
    tasks: taskViews,
    habits: habitViews,
    totals: {
      tasksActive: taskViews.filter((t) => t.status === 'active').length,
      tasksDoneToday: taskViews.filter((t) => t.doneToday).length,
      habitsScheduled: habitViews.filter((h) => h.scheduledToday).length,
      habitsDoneToday: habitViews.filter((h) => h.doneToday).length
    }
  };
}