import type { VeroquestDB } from '../../infrastructure/database/db';
import type { PomodoroMode, PomodoroSession, PomodoroSettings, FocusStats, TimerView } from '../../domain/pomodoro/types';

export interface PomodoroServiceDeps {
  db: VeroquestDB;
  nowISO: () => string;
  newId: () => string;
}

export interface PomodoroActionResult {
  session: PomodoroSession | null;
  changed: boolean;
  awarded: boolean;
  totalXp: number;
  level: number;
  nextMode: PomodoroMode;
}

export interface PomodoroState {
  settings: PomodoroSettings;
  active: PomodoroSession | null;
  timer: TimerView | null;
  stats: FocusStats;
  nextMode: PomodoroMode;
}