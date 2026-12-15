import type { FocusStats, PomodoroMode, PomodoroSession, PomodoroSettings, TimerView } from '../../domain/pomodoro/types';
import {
  completeSession,
  defaultSettings,
  focusSessions,
  focusStats,
  interruptSession,
  isDue,
  isRunning,
  nextMode,
  startSession,
  timerView,
  validateSettings
} from '../../domain/pomodoro/pomodoro';
import type { ProgressEvent } from '../../domain/progress/types';
import { applyAward, totalXp } from '../../domain/progress/events';
import { focusXp, levelProgress } from '../../domain/progress/xp';
import { localDateInZone } from '../../shared/utils/time';
import type { PomodoroActionResult, PomodoroServiceDeps, PomodoroState } from './types';

const SETTINGS_KEY = 'pomodoro';

export class PomodoroService {
  constructor(private readonly deps: PomodoroServiceDeps) {}

  private get db() {
    return this.deps.db;
  }

  private now(): string {
    return this.deps.nowISO();
  }

  private async timezoneOf(profileId: string): Promise<string> {
    const p = await this.db.profiles.get(profileId);
    if (!p) throw new Error('Unknown profile');
    return p.settings.timezone;
  }

  private async loadSessions(profileId: string): Promise<PomodoroSession[]> {
    return this.db.pomodoroSessions.where('profileId').equals(profileId).toArray();
  }

  private async loadProgress(profileId: string): Promise<ProgressEvent[]> {
    return this.db.progressEvents.where('profileId').equals(profileId).toArray();
  }

  private async findActive(profileId: string): Promise<PomodoroSession | null> {
    const all = await this.loadSessions(profileId);
    const running = all.filter(isRunning);
    if (running.length === 0) return null;
    return running.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0];
  }

  private completedFocusCount(all: PomodoroSession[]): number {
    return focusSessions(all).filter((s) => s.status === 'completed' && s.endedAt).length;
  }

  private async result(
    profileId: string, session: PomodoroSession | null, changed: boolean, awarded: boolean
  ): Promise<PomodoroActionResult> {
    const all = await this.loadSessions(profileId);
    const xp = totalXp(await this.loadProgress(profileId));
    const count = this.completedFocusCount(all);
    const last = session?.mode ?? 'long-break';
    return {
      session,
      changed,
      awarded,
      totalXp: xp,
      level: levelProgress(xp).level,
      nextMode: nextMode(last, count, await this.getSettings(profileId))
    };
  }

  async getSettings(profileId: string): Promise<PomodoroSettings> {
    const rec = await this.db.settings
      .where('[profileId+key]')
      .equals([profileId, SETTINGS_KEY])
      .first();
    if (!rec) return defaultSettings();
    try {
      const parsed = JSON.parse(rec.value) as Partial<PomodoroSettings>;
      const merged = { ...defaultSettings(), ...parsed };
      validateSettings(merged);
      return merged;
    } catch {
      return defaultSettings();
    }
  }

  async updateSettings(profileId: string, patch: Partial<PomodoroSettings>): Promise<PomodoroSettings> {
    await this.timezoneOf(profileId);
    const current = await this.getSettings(profileId);
    const merged = { ...current, ...patch };
    validateSettings(merged);

    const existing = await this.db.settings
      .where('[profileId+key]')
      .equals([profileId, SETTINGS_KEY])
      .first();

    const record = {
      id: existing?.id ?? this.deps.newId(),
      profileId,
      key: SETTINGS_KEY,
      value: JSON.stringify(merged),
      updatedAt: this.now()
    };
    await this.db.settings.put(record);
    return merged;
  }

  async start(
    profileId: string, mode?: PomodoroMode, taskId?: string
  ): Promise<PomodoroActionResult> {
    await this.timezoneOf(profileId);
    const active = await this.findActive(profileId);
    if (active) return this.result(profileId, active, false, false);

    const settings = await this.getSettings(profileId);
    const all = await this.loadSessions(profileId);
    const count = this.completedFocusCount(all);
    const chosen = mode ?? nextMode('long-break', count, settings);

    const session = startSession(this.deps.newId(), profileId, chosen, settings, this.now(), taskId);
    await this.db.pomodoroSessions.add(session);
    return this.result(profileId, session, true, false);
  }

  async complete(profileId: string): Promise<PomodoroActionResult> {
    const active = await this.findActive(profileId);
    if (!active) return this.result(profileId, null, false, false);

    const done = completeSession(active, this.now());
    const shouldAward = done.mode === 'focus';

    if (!shouldAward) {
      await this.db.pomodoroSessions.put(done);
      return this.result(profileId, done, true, false);
    }

    const progress = await this.loadProgress(profileId);
    const award: ProgressEvent = {
      id: this.deps.newId(),
      profileId,
      entityType: 'achievement',
      entityId: done.id,
      eventType: 'award',
      points: focusXp(done.actualSeconds),
      occurredAt: this.now(),
      idempotencyKey: 'pomodoro:' + done.id
    };
    const applied = applyAward(progress, award);

    await this.db.transaction('rw', [this.db.pomodoroSessions, this.db.progressEvents], async () => {
      await this.db.pomodoroSessions.put(done);
      if (applied.accepted) await this.db.progressEvents.add(award);
    });

    return this.result(profileId, done, true, applied.accepted);
  }

  async interrupt(profileId: string): Promise<PomodoroActionResult> {
    const active = await this.findActive(profileId);
    if (!active) return this.result(profileId, null, false, false);
    const stopped = interruptSession(active, this.now());
    await this.db.pomodoroSessions.put(stopped);
    return this.result(profileId, stopped, true, false);
  }

  async tick(profileId: string): Promise<PomodoroActionResult> {
    const active = await this.findActive(profileId);
    if (!active) return this.result(profileId, null, false, false);
    if (!isDue(active, this.now())) return this.result(profileId, active, false, false);
    return this.complete(profileId);
  }

  async getActive(profileId: string): Promise<PomodoroSession | null> {
    return this.findActive(profileId);
  }

  async getTimer(profileId: string): Promise<TimerView | null> {
    const active = await this.findActive(profileId);
    if (!active) return null;
    return timerView(active, this.now());
  }

  async stats(profileId: string, localDate?: string): Promise<FocusStats> {
    const tz = await this.timezoneOf(profileId);
    const day = localDate ?? localDateInZone(this.now(), tz);
    return focusStats(await this.loadSessions(profileId), day, tz);
  }

  async history(profileId: string, limit = 20): Promise<PomodoroSession[]> {
    const all = await this.loadSessions(profileId);
    return all
      .filter((s) => !!s.endedAt)
      .sort((a, b) => ((a.endedAt ?? '') < (b.endedAt ?? '') ? 1 : -1))
      .slice(0, Math.max(0, limit));
  }

  async state(profileId: string): Promise<PomodoroState> {
    const settings = await this.getSettings(profileId);
    const active = await this.findActive(profileId);
    const all = await this.loadSessions(profileId);
    const tz = await this.timezoneOf(profileId);
    const day = localDateInZone(this.now(), tz);
    const count = this.completedFocusCount(all);
    return {
      settings,
      active,
      timer: active ? timerView(active, this.now()) : null,
      stats: focusStats(all, day, tz),
      nextMode: nextMode(active?.mode ?? 'long-break', count, settings)
    };
  }
}