import type { Habit, HabitDraft, HabitLog } from '../../domain/habit/types';
import {
  addCompletion,
  archiveHabit,
  completionsOn,
  createHabit,
  habitStreak,
  isScheduledOn,
  skipDay,
  undoCompletion
} from '../../domain/habit/habit';
import type { ProgressEvent } from '../../domain/progress/types';
import { applyAward, reverseAward, totalXp } from '../../domain/progress/events';
import { habitXp, levelProgress } from '../../domain/progress/xp';
import { localDateInZone } from '../../shared/utils/time';
import type { HabitActionResult, HabitServiceDeps } from './types';
import { closeDay } from '../../domain/habit/habit';
import { pauseHabit, resumeHabit } from '../../domain/habit/habit';

export interface HabitPatch {
  title?: string;
  description?: string;
  categoryId?: string;
  targetPerDay?: number;
}

export class HabitService {
  constructor(private readonly deps: HabitServiceDeps) {}

  private get db() {
    return this.deps.db;
  }

  private now(): string {
    return this.deps.nowISO();
  }

  private async loadHabit(habitId: string): Promise<Habit> {
    const h = await this.db.habits.get(habitId);
    if (!h) throw new Error('Unknown habit');
    return h;
  }

  private async loadLogs(habitId: string): Promise<HabitLog[]> {
    return this.db.habitLogs.where('habitId').equals(habitId).toArray();
  }

  private async loadProgress(profileId: string): Promise<ProgressEvent[]> {
    return this.db.progressEvents.where('profileId').equals(profileId).toArray();
  }

  private async loadProfileTimezone(profileId: string): Promise<string> {
    const profile = await this.db.profiles.get(profileId);
    if (!profile) throw new Error('Unknown profile');
    return profile.settings.timezone;
  }
 
  private async snapshot(habit: Habit, changed: boolean, today: string): Promise<HabitActionResult> {
    const logs = await this.loadLogs(habit.id);
    const progress = await this.loadProgress(habit.profileId);
    const xp = totalXp(progress);
    const st = habitStreak(logs, habit, today);
    return {
      habit,
      changed,
      completionsToday: completionsOn(logs, habit.id, today),
      totalXp: xp,
      level: levelProgress(xp).level,
      streak: { current: st.current, best: st.best }
    };
  }

  async list(profileId: string): Promise<Habit[]> {
    return this.db.habits.where('profileId').equals(profileId).toArray();
  }

  async create(profileId: string, draft: HabitDraft): Promise<Habit> {
    const habit = createHabit(this.deps.newId(), profileId, draft, this.now());
    await this.db.habits.add(habit);
    return habit;
  }

  async edit(habitId: string, patch: HabitPatch): Promise<Habit> {
    const h = await this.loadHabit(habitId);
    const next: Habit = { ...h, updatedAt: this.now() };
    if (patch.title !== undefined) next.title = patch.title.trim();
    if (patch.description !== undefined) next.description = patch.description;
    if (patch.categoryId !== undefined) next.categoryId = patch.categoryId;
    if (patch.targetPerDay !== undefined) {
      if (!Number.isInteger(patch.targetPerDay) || patch.targetPerDay < 1 || patch.targetPerDay > 10) {
        throw new Error('targetPerDay must be 1..10');
      }
      next.targetPerDay = patch.targetPerDay;
    }
    await this.db.habits.put(next);
    return next;
  }

  async archive(habitId: string): Promise<Habit> {
    const h = await this.loadHabit(habitId);
    const next = archiveHabit(h, this.now());
    await this.db.habits.put(next);
    return next;
  }

  async unarchive(habitId: string): Promise<Habit> {
    const h = await this.loadHabit(habitId);
    if (!h.archivedAt) return h;
    const next: Habit = { ...h, updatedAt: this.now() };
    delete next.archivedAt;
    await this.db.habits.put(next);
    return next;
  }

     async complete(habitId: string, localDate?: string, note?: string): Promise<HabitActionResult> {
    const h = await this.loadHabit(habitId);
    const timezone = await this.loadProfileTimezone(h.profileId);
    const today = localDate || localDateInZone(this.now(), timezone);
    const logs = await this.loadLogs(h.id);

    if (!isScheduledOn(h.frequency, today)) return this.snapshot(h, false, today);

    const before = completionsOn(logs, h.id, today);
    const result = addCompletion(logs, h, today, this.now(), this.deps.newId());
    if (!result.added) return this.snapshot(h, false, today);

    const newLog = result.logs[result.logs.length - 1];
    if (note) newLog.note = note;

    const progress = await this.loadProgress(h.profileId);
    const baseKey = 'habit:' + h.id + ':' + today;
    const existingAwards = progress.filter(
      (e) => e.entityType === 'habit' && e.entityId === h.id && e.idempotencyKey.startsWith(baseKey)
    ).length;
    const key = existingAwards === 0 ? baseKey : baseKey + '#' + (existingAwards + 1);

    const award: ProgressEvent = {
      id: this.deps.newId(),
      profileId: h.profileId,
      entityType: 'habit',
      entityId: h.id,
      eventType: 'award',
      points: habitXp(),
      occurredAt: this.now(),
      idempotencyKey: key
    };

    const applied = applyAward(progress, award);

    await this.db.transaction('rw', [this.db.habitLogs, this.db.progressEvents], async () => {
      await this.db.habitLogs.add(newLog);
      if (applied.accepted) await this.db.progressEvents.add(award);
    });

    return this.snapshot(h, true, today);
  }

  async undo(habitId: string, localDate?: string): Promise<HabitActionResult> {
    const h = await this.loadHabit(habitId);
    const timezone = await this.loadProfileTimezone(h.profileId);
    const today = localDate || localDateInZone(this.now(), timezone);
    const logs = await this.loadLogs(h.id);

    const dayLogs = logs.filter((l: HabitLog) => l.habitId === h.id && l.localDate === today);
    const lastCompleted = dayLogs.filter((l: HabitLog) => l.status === 'completed').pop();
    const lastSkipped = dayLogs.filter((l: HabitLog) => l.status === 'skipped').pop();
    const toRemove = lastCompleted || lastSkipped;
    if (!toRemove) return this.snapshot(h, false, today);

    const completionsBefore = dayLogs.filter((l: HabitLog) => l.status === 'completed').length;

    await this.db.transaction('rw', [this.db.habitLogs, this.db.progressEvents], async () => {
      await this.db.habitLogs.delete(toRemove.id);
      if (toRemove.status === 'completed' && completionsBefore > 0) {
        const baseKey = 'habit:' + h.id + ':' + today;
        const key = completionsBefore === 1 ? baseKey : baseKey + '#' + completionsBefore;
        const progress = await this.loadProgress(h.profileId);
        const original = progress.find((e) => e.idempotencyKey === key && e.eventType === 'award');
        if (original) {
          const reversed = reverseAward(progress, original.id, this.deps.newId(), this.now());
          if (reversed.accepted && reversed.reversal) {
            await this.db.progressEvents.add(reversed.reversal);
          }
        }
      }
    });

    return this.snapshot(h, true, today);
  }

  async skip(habitId: string, localDate?: string, reason?: string): Promise<HabitActionResult> {
    const h = await this.loadHabit(habitId);
    const timezone = await this.loadProfileTimezone(h.profileId);
    const today = localDate || localDateInZone(this.now(), timezone);
    const logs = await this.loadLogs(h.id);

    const result = skipDay(logs, h, today, this.deps.newId());
    if (!result.added) return this.snapshot(h, false, today);

    const newLog = result.logs[result.logs.length - 1];
    if (reason) newLog.note = reason;

    await this.db.habitLogs.add(newLog);
    return this.snapshot(h, true, today);
  }

    async remove(habitId: string): Promise<{ removed: boolean; logsPreserved: number }> {
    const h = await this.loadHabit(habitId);
    const logsCount = await this.db.habitLogs.where('habitId').equals(habitId).count();
    await this.db.habits.delete(habitId);
    return { removed: true, logsPreserved: logsCount };
  }

  async markMissed(habitId: string, localDate?: string): Promise<HabitActionResult> {
    const h = await this.loadHabit(habitId);
    const timezone = await this.loadProfileTimezone(h.profileId);
    const today = localDate || localDateInZone(this.now(), timezone);
    const logs = await this.loadLogs(h.id);

    const result = closeDay(logs, h, today, this.deps.newId());
    if (!result.added) return this.snapshot(h, false, today);

    const newLog = result.logs[result.logs.length - 1];
    await this.db.habitLogs.add(newLog);
    return this.snapshot(h, true, today);
  }
  async pause(habitId: string, localDate?: string): Promise<Habit & { pausedAt?: string }> {
    const h = await this.loadHabit(habitId);
    const today = localDate || localDateInZone(this.now(), 'UTC');
    const next = pauseHabit(h, today, this.now());
    await this.db.habits.put(next);
    return { ...next, pausedAt: today };
  }

  async resume(habitId: string, localDate?: string): Promise<Habit> {
    const h = await this.loadHabit(habitId);
    const today = localDate || localDateInZone(this.now(), 'UTC');
    const next = resumeHabit(h, today, this.now());
    await this.db.habits.put(next);
    return next;
  }
}