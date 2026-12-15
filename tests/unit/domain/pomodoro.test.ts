import { describe, expect, it } from 'vitest';
import {
  completeSession, defaultSettings, elapsedSeconds, focusStats, formatClock,
  interruptSession, isDue, isRunning, nextMode, plannedSeconds, remainingSeconds,
  startSession, timerView, validateSettings
} from '../../../src/domain/pomodoro/pomodoro';
import { focusXp } from '../../../src/domain/progress/xp';
import type { PomodoroSettings } from '../../../src/domain/pomodoro/types';

const T0 = '2026-12-13T10:00:00.000Z';
const T10 = '2026-12-13T10:10:00.000Z';
const T25 = '2026-12-13T10:25:00.000Z';
const T30 = '2026-12-13T10:30:00.000Z';

const settings = (over: Partial<PomodoroSettings> = {}): PomodoroSettings => ({
  ...defaultSettings(), ...over
});

const mk = (mode: 'focus' | 'short-break' | 'long-break' = 'focus') =>
  startSession('s1', 'p1', mode, settings(), T0);

describe('domain/pomodoro', () => {
  it('defaultSettings: классические 25/5/15, цикл 4', () => {
    const s = defaultSettings();
    expect(s.focusMinutes).toBe(25);
    expect(s.shortBreakMinutes).toBe(5);
    expect(s.longBreakMinutes).toBe(15);
    expect(s.longBreakEvery).toBe(4);
    expect(s.autoStartBreaks).toBe(false);
  });

  it('validateSettings: границы и целочисленность', () => {
    expect(() => validateSettings(settings())).not.toThrow();
    expect(() => validateSettings(settings({ focusMinutes: 0 }))).toThrow();
    expect(() => validateSettings(settings({ focusMinutes: 121 }))).toThrow();
    expect(() => validateSettings(settings({ focusMinutes: 2.5 }))).toThrow();
    expect(() => validateSettings(settings({ shortBreakMinutes: 61 }))).toThrow();
    expect(() => validateSettings(settings({ longBreakEvery: 1 }))).toThrow();
    expect(() => validateSettings(settings({ longBreakEvery: 11 }))).toThrow();
  });

  it('plannedSeconds: по режиму', () => {
    const s = settings();
    expect(plannedSeconds('focus', s)).toBe(1500);
    expect(plannedSeconds('short-break', s)).toBe(300);
    expect(plannedSeconds('long-break', s)).toBe(900);
  });

  it('startSession: форма и валидация владельца', () => {
    const x = mk();
    expect(x.profileId).toBe('p1');
    expect(x.plannedSeconds).toBe(1500);
    expect(x.actualSeconds).toBe(0);
    expect(isRunning(x)).toBe(true);
    expect(() => startSession('s', '  ', 'focus', settings(), T0)).toThrow();
  });

  it('elapsed и remaining: клампинг в 0..planned', () => {
    const x = mk();
    expect(elapsedSeconds(x, T0)).toBe(0);
    expect(elapsedSeconds(x, T10)).toBe(600);
    expect(elapsedSeconds(x, T25)).toBe(1500);
    expect(elapsedSeconds(x, T30)).toBe(1500);
    expect(remainingSeconds(x, T10)).toBe(900);
    expect(remainingSeconds(x, T30)).toBe(0);
  });

  it('isDue: только когда время вышло и сессия ещё идёт', () => {
    const x = mk();
    expect(isDue(x, T10)).toBe(false);
    expect(isDue(x, T25)).toBe(true);
    expect(isDue(completeSession(x, T25), T30)).toBe(false);
  });

  it('completeSession: полный planned, повтор no-op', () => {
    const done = completeSession(mk(), T25);
    expect(done.status).toBe('completed');
    expect(done.actualSeconds).toBe(1500);
    expect(done.endedAt).toBe(T25);
    expect(isRunning(done)).toBe(false);
    expect(completeSession(done, T30)).toEqual(done);
  });

  it('interruptSession: фиксирует фактическое время', () => {
    const bad = interruptSession(mk(), T10);
    expect(bad.status).toBe('interrupted');
    expect(bad.actualSeconds).toBe(600);
    expect(bad.endedAt).toBe(T10);
    expect(interruptSession(bad, T25)).toEqual(bad);
  });

  it('timerView: процент и остаток', () => {
    const v = timerView(mk(), T10);
    expect(v.running).toBe(true);
    expect(v.elapsed).toBe(600);
    expect(v.remaining).toBe(900);
    expect(v.progressPercent).toBe(40);
    const end = timerView(mk(), T30);
    expect(end.progressPercent).toBe(100);
    expect(end.remaining).toBe(0);
  });

  it('nextMode: цикл focus → short ×3 → long', () => {
    const s = settings();
    expect(nextMode('focus', 1, s)).toBe('short-break');
    expect(nextMode('focus', 2, s)).toBe('short-break');
    expect(nextMode('focus', 3, s)).toBe('short-break');
    expect(nextMode('focus', 4, s)).toBe('long-break');
    expect(nextMode('focus', 8, s)).toBe('long-break');
    expect(nextMode('short-break', 1, s)).toBe('focus');
    expect(nextMode('long-break', 4, s)).toBe('focus');
  });

  it('focusStats: только focus за нужный день, прерывания отдельно', () => {
    const a = completeSession(startSession('a', 'p1', 'focus', settings(), T0), T25);
    const b = interruptSession(startSession('b', 'p1', 'focus', settings(), T10), T25);
    const c = completeSession(startSession('c', 'p1', 'short-break', settings(), T0), T25);
    const st = focusStats([a, b, c], '2026-12-13', 'UTC');
    expect(st.sessions).toBe(1);
    expect(st.minutes).toBe(25);
    expect(st.interrupted).toBe(1);
    const other = focusStats([a], '2026-12-14', 'UTC');
    expect(other.sessions).toBe(0);
  });

  it('focusStats: часовой пояс сдвигает день', () => {
    const late = completeSession(
      startSession('x', 'p1', 'focus', settings(), '2026-12-13T22:30:00.000Z'),
      '2026-12-13T22:55:00.000Z'
    );
    expect(focusStats([late], '2026-12-13', 'UTC').sessions).toBe(1);
    expect(focusStats([late], '2026-12-14', 'Europe/Moscow').sessions).toBe(1);
  });

  it('formatClock: MM:SS с ведущими нулями', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(59)).toBe('00:59');
    expect(formatClock(600)).toBe('10:00');
    expect(formatClock(1500)).toBe('25:00');
    expect(formatClock(-5)).toBe('00:00');
  });

  it('focusXp: 1 XP за минуту, минимум 5', () => {
    expect(focusXp(1500)).toBe(25);
    expect(focusXp(600)).toBe(10);
    expect(focusXp(60)).toBe(5);
    expect(focusXp(0)).toBe(5);
    expect(focusXp(-100)).toBe(5);
  });

  it('детерминизм: одинаковый вход даёт одинаковый выход', () => {
    expect(mk()).toEqual(mk());
    expect(timerView(mk(), T10)).toEqual(timerView(mk(), T10));
  });
});