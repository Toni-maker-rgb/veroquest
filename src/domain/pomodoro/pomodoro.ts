import { localDateInZone } from '../../shared/utils/time';
import type {
  FocusStats, PomodoroMode, PomodoroSession, PomodoroSettings, TimerView
} from './types';

export function defaultSettings(): PomodoroSettings {
  return {
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakEvery: 4,
    autoStartBreaks: false,
    autoStartFocus: false
  };
}

export function validateSettings(s: PomodoroSettings): void {
  const int = (n: number) => Number.isInteger(n);
  if (!int(s.focusMinutes) || s.focusMinutes < 1 || s.focusMinutes > 120) {
    throw new Error('focusMinutes must be 1..120');
  }
  if (!int(s.shortBreakMinutes) || s.shortBreakMinutes < 1 || s.shortBreakMinutes > 60) {
    throw new Error('shortBreakMinutes must be 1..60');
  }
  if (!int(s.longBreakMinutes) || s.longBreakMinutes < 1 || s.longBreakMinutes > 60) {
    throw new Error('longBreakMinutes must be 1..60');
  }
  if (!int(s.longBreakEvery) || s.longBreakEvery < 2 || s.longBreakEvery > 10) {
    throw new Error('longBreakEvery must be 2..10');
  }
}

export function plannedSeconds(mode: PomodoroMode, s: PomodoroSettings): number {
  if (mode === 'focus') return s.focusMinutes * 60;
  if (mode === 'short-break') return s.shortBreakMinutes * 60;
  return s.longBreakMinutes * 60;
}

export function startSession(
  id: string,
  profileId: string,
  mode: PomodoroMode,
  s: PomodoroSettings,
  nowISO: string,
  taskId?: string
): PomodoroSession {
  if (!profileId.trim()) throw new Error('profileId is required');
  return {
    id,
    profileId,
    taskId,
    mode,
    plannedSeconds: plannedSeconds(mode, s),
    actualSeconds: 0,
    startedAt: nowISO,
    status: 'completed'
  };
}

export function isRunning(s: PomodoroSession): boolean {
  return !s.endedAt;
}

export function elapsedSeconds(s: PomodoroSession, nowISO: string): number {
  const start = Date.parse(s.startedAt);
  const end = s.endedAt ? Date.parse(s.endedAt) : Date.parse(nowISO);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  const raw = Math.max(0, Math.floor((end - start) / 1000));
  return Math.min(raw, s.plannedSeconds);
}

export function remainingSeconds(s: PomodoroSession, nowISO: string): number {
  return Math.max(0, s.plannedSeconds - elapsedSeconds(s, nowISO));
}

export function isDue(s: PomodoroSession, nowISO: string): boolean {
  return isRunning(s) && remainingSeconds(s, nowISO) === 0;
}

export function completeSession(s: PomodoroSession, nowISO: string): PomodoroSession {
  if (!isRunning(s)) return s;
  return { ...s, status: 'completed', actualSeconds: s.plannedSeconds, endedAt: nowISO };
}

export function interruptSession(s: PomodoroSession, nowISO: string): PomodoroSession {
  if (!isRunning(s)) return s;
  return { ...s, status: 'interrupted', actualSeconds: elapsedSeconds(s, nowISO), endedAt: nowISO };
}

export function timerView(s: PomodoroSession, nowISO: string): TimerView {
  const elapsed = elapsedSeconds(s, nowISO);
  const remaining = Math.max(0, s.plannedSeconds - elapsed);
  const pct = s.plannedSeconds > 0 ? Math.round((elapsed / s.plannedSeconds) * 100) : 0;
  return {
    running: isRunning(s),
    elapsed,
    remaining,
    planned: s.plannedSeconds,
    progressPercent: Math.min(100, Math.max(0, pct))
  };
}

export function nextMode(
  lastMode: PomodoroMode, completedFocusInCycle: number, s: PomodoroSettings
): PomodoroMode {
  if (lastMode !== 'focus') return 'focus';
  if (completedFocusInCycle > 0 && completedFocusInCycle % s.longBreakEvery === 0) return 'long-break';
  return 'short-break';
}

export function focusSessions(sessions: PomodoroSession[]): PomodoroSession[] {
  return sessions.filter((x) => x.mode === 'focus');
}

export function focusStats(
  sessions: PomodoroSession[], localDate: string, timeZone: string
): FocusStats {
  const mine = focusSessions(sessions).filter(
    (x) => localDateInZone(x.startedAt, timeZone) === localDate
  );
  const completed = mine.filter((x) => x.status === 'completed' && x.endedAt);
  const seconds = completed.reduce((acc, x) => acc + x.actualSeconds, 0);
  return {
    sessions: completed.length,
    minutes: Math.floor(seconds / 60),
    interrupted: mine.filter((x) => x.status === 'interrupted' && x.endedAt).length
  };
}

export function formatClock(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(t / 60);
  const sec = t % 60;
  return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
}