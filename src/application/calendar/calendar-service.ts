import type { ActivityEntry } from '../../domain/calendar/types';
import {
  buildMonthGrid,
  buildDaySummaries,
  buildMonthSummary,
  getDaySummary
} from '../../domain/calendar/calendar';
import { localDateInZone } from '../../shared/utils/time';
import type { CalendarServiceDeps, DayView, MonthView } from './types';

export class CalendarService {
  constructor(private readonly deps: CalendarServiceDeps) {}

  private get db() {
    return this.deps.db;
  }

  private async loadActivities(profileId: string, from: string, to: string): Promise<ActivityEntry[]> {
    const entries: ActivityEntry[] = [];

    const tasks = await this.db.tasks.where('profileId').equals(profileId).toArray();
    for (const t of tasks) {
      if (t.completedAt) {
        const d = localDateInZone(t.completedAt, 'UTC');
        if (d >= from && d <= to) entries.push({ localDate: d, type: 'task' });
      }
    }

    const logs = await this.db.habitLogs
      .where('[profileId+localDate]')
      .between([profileId, from], [profileId, to], true, true)
      .toArray();
    for (const l of logs) {
      if (l.status === 'completed') entries.push({ localDate: l.localDate, type: 'habit' });
    }

    const quests = await this.db.quests.where('profileId').equals(profileId).toArray();
    for (const q of quests) {
      if (q.completedAt) {
        const d = localDateInZone(q.completedAt, 'UTC');
        if (d >= from && d <= to) entries.push({ localDate: d, type: 'quest' });
      }
    }

    const journal = await this.db.journalEntries
      .where('[profileId+localDate]')
      .between([profileId, from], [profileId, to], true, true)
      .toArray();
    for (const j of journal) {
      entries.push({ localDate: j.localDate, type: 'journal' });
    }

    return entries;
  }

  async getMonthView(profileId: string, year: number, month: number): Promise<MonthView> {
    const profile = await this.db.profiles.get(profileId);
    if (!profile) throw new Error('Unknown profile');

    const weekStartsOn = profile.settings.weekStartsOn;
    const today = localDateInZone(this.deps.nowISO(), profile.settings.timezone);
    const grid = buildMonthGrid(year, month, weekStartsOn, today);

    const from = grid.cells[0].localDate;
    const to = grid.cells[grid.cells.length - 1].localDate;
    const activities = await this.loadActivities(profileId, from, to);

    const days = buildDaySummaries(activities, year, month);
    const summary = buildMonthSummary(activities, year, month);

    return { grid, days, summary };
  }

  async getDayView(profileId: string, localDate: string): Promise<DayView> {
    const profile = await this.db.profiles.get(profileId);
    if (!profile) throw new Error('Unknown profile');

    const activities = await this.loadActivities(profileId, localDate, localDate);
    const summary = getDaySummary(activities, localDate);

    const tasks = await this.db.tasks.where('profileId').equals(profileId).toArray();
    const dayTasks = tasks
      .filter((t) => t.completedAt && localDateInZone(t.completedAt, 'UTC') === localDate)
      .map((t) => ({ id: t.id, title: t.title, done: true }));

    const logs = await this.db.habitLogs
      .where('[profileId+localDate]')
      .equals([profileId, localDate])
      .toArray();
    const habits = await this.db.habits.where('profileId').equals(profileId).toArray();
    const dayHabits = habits
      .filter((h) => logs.some((l) => l.habitId === h.id && l.status === 'completed'))
      .map((h) => ({ id: h.id, title: h.title, done: true }));

    const journal = await this.db.journalEntries
      .where('[profileId+localDate]')
      .equals([profileId, localDate])
      .toArray();
    const dayJournal = journal.map((j) => ({ id: j.id, text: j.text }));

    return { summary, tasks: dayTasks, habits: dayHabits, journal: dayJournal };
  }
}