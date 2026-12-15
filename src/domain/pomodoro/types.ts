export type PomodoroMode = 'focus' | 'short-break' | 'long-break';
export type SessionStatus = 'completed' | 'interrupted';

export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakEvery: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
}

export interface PomodoroSession {
  id: string;
  profileId: string;
  taskId?: string;
  mode: PomodoroMode;
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: string;
  endedAt?: string;
  status: SessionStatus;
}

export interface FocusStats {
  sessions: number;
  minutes: number;
  interrupted: number;
}

export interface TimerView {
  running: boolean;
  elapsed: number;
  remaining: number;
  planned: number;
  progressPercent: number;
}