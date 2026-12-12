import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/shared/utils/date.ts': `const DATE_RE = /^\\d{4}-\\d{2}-\\d{2}$/;

export function isLocalDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function addDays(localDate: string, n: number): string {
  const [y, m, d] = localDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function weekdayOf(localDate: string): number {
  const [y, m, d] = localDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}
`,
  'src/domain/task/types.ts': `export type TaskStatus = 'active' | 'completed' | 'cancelled' | 'archived';
export type TaskPriority = 1 | 2 | 3;
export type TaskDifficulty = 1 | 2 | 3 | 4 | 5;
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type RecurrenceRule =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: Weekday[] }
  | { kind: 'everyNDays'; n: number };

export interface Task {
  id: string;
  profileId: string;
  title: string;
  description?: string;
  categoryId?: string;
  status: TaskStatus;
  priority: TaskPriority;
  difficulty: TaskDifficulty;
  dueAt?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  archivedAt?: string;
  recurrence?: RecurrenceRule;
}

export interface TaskDraft {
  title: string;
  description?: string;
  categoryId?: string;
  priority?: TaskPriority;
  difficulty?: TaskDifficulty;
  dueAt?: string;
  recurrence?: RecurrenceRule;
}

export type TaskEventType = 'task_completed' | 'task_completion_reversed';

export interface TaskEvent {
  id: string;
  profileId: string;
  taskId: string;
  type: TaskEventType;
  occurredAt: string;
  idempotencyKey: string;
  reversalOf?: string;
}

export interface TaskPatch {
  title?: string;
  description?: string;
  categoryId?: string;
  priority?: TaskPriority;
  difficulty?: TaskDifficulty;
  dueAt?: string;
  recurrence?: RecurrenceRule;
}
`,
  'src/domain/task/task.ts': `import type { RecurrenceRule, Task, TaskDraft, TaskEvent, TaskPatch, Weekday } from './types';
import { addDays, dayDiff, isLocalDate, weekdayOf } from '../../shared/utils/date';

const MAX_DAYS = 3660;

function parseISO(s: string): number {
  const t = Date.parse(s);
  if (Number.isNaN(t)) throw new Error('Invalid ISO date: ' + s);
  return t;
}

function validRecurrence(r: RecurrenceRule): boolean {
  if (r.kind === 'daily') return true;
  if (r.kind === 'weekdays') {
    return r.days.length > 0 &&
      r.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) &&
      new Set(r.days).size === r.days.length;
  }
  return Number.isInteger(r.n) && r.n >= 1 && r.n <= 365;
}

export function isScheduledOn(r: RecurrenceRule, createdDate: string, localDate: string): boolean {
  if (r.kind === 'daily') return true;
  if (r.kind === 'weekdays') return r.days.includes(weekdayOf(localDate) as Weekday);
  const diff = dayDiff(createdDate, localDate);
  return diff >= 0 && diff % r.n === 0;
}

export function createTask(id: string, profileId: string, draft: TaskDraft, nowISO: string): Task {
  if (!draft.title.trim()) throw new Error('Task title is required');
  const priority = draft.priority ?? 2;
  const difficulty = draft.difficulty ?? 1;
  if (!Number.isInteger(priority) || priority < 1 || priority > 3) throw new Error('priority must be 1..3');
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) throw new Error('difficulty must be 1..5');
  if (draft.dueAt !== undefined) parseISO(draft.dueAt);
  if (draft.recurrence && !validRecurrence(draft.recurrence)) throw new Error('Invalid recurrence rule');
  return {
    id, profileId,
    title: draft.title.trim(),
    description: draft.description,
    categoryId: draft.categoryId,
    status: 'active',
    priority, difficulty,
    dueAt: draft.dueAt,
    createdAt: nowISO,
    updatedAt: nowISO,
    recurrence: draft.recurrence
  };
}

export function editTask(task: Task, patch: TaskPatch, nowISO: string): { task: Task; changed: boolean } {
  if (task.status === 'archived') return { task, changed: false };
  if (patch.title !== undefined && !patch.title.trim()) throw new Error('Task title is required');
  if (patch.priority !== undefined && (!Number.isInteger(patch.priority) || patch.priority < 1 || patch.priority > 3)) throw new Error('priority must be 1..3');
  if (patch.difficulty !== undefined && (!Number.isInteger(patch.difficulty) || patch.difficulty < 1 || patch.difficulty > 5)) throw new Error('difficulty must be 1..5');
  if (patch.dueAt !== undefined) parseISO(patch.dueAt);
  if (patch.recurrence !== undefined && !validRecurrence(patch.recurrence)) throw new Error('Invalid recurrence rule');
  const next: Task = {
    ...task,
    title: patch.title !== undefined ? patch.title.trim() : task.title,
    description: patch.description !== undefined ? patch.description : task.description,
    categoryId: patch.categoryId !== undefined ? patch.categoryId : task.categoryId,
    priority: patch.priority !== undefined ? patch.priority : task.priority,
    difficulty: patch.difficulty !== undefined ? patch.difficulty : task.difficulty,
    dueAt: patch.dueAt !== undefined ? patch.dueAt : task.dueAt,
    recurrence: patch.recurrence !== undefined ? patch.recurrence : task.recurrence,
    updatedAt: nowISO
  };
  const changed =
    next.title !== task.title || next.description !== task.description ||
    next.categoryId !== task.categoryId || next.priority !== task.priority ||
    next.difficulty !== task.difficulty || next.dueAt !== task.dueAt ||
    JSON.stringify(next.recurrence) !== JSON.stringify(task.recurrence);
  return { task: changed ? next : task, changed };
}

export function cancelTask(task: Task, nowISO: string): { task: Task; changed: boolean } {
  if (task.status !== 'active') return { task, changed: false };
  return { task: { ...task, status: 'cancelled', updatedAt: nowISO }, changed: true };
}

export function archiveTask(task: Task, nowISO: string): { task: Task; changed: boolean } {
  if (task.status === 'archived') return { task, changed: false };
  return { task: { ...task, status: 'archived', archivedAt: nowISO, updatedAt: nowISO }, changed: true };
}

export function countsAsMissed(task: Task, today: string): boolean {
  return task.status === 'active' && !!task.dueAt && task.dueAt.slice(0, 10) < today;
}

function instanceKey(task: Task, localDate?: string): string | null {
  if (task.recurrence) {
    if (!localDate || !isLocalDate(localDate)) return null;
    return 'task:' + task.id + ':' + localDate;
  }
  return 'task:' + task.id + ':once';
}

function netCompleted(events: TaskEvent[], key: string): TaskEvent | null {
  const reversed = new Set(
    events.filter((e) => e.type === 'task_completion_reversed' && e.reversalOf).map((e) => e.reversalOf)
  );
  const completions = events.filter((e) => e.idempotencyKey === key && e.type === 'task_completed');
  for (let i = completions.length - 1; i >= 0; i--) {
    if (!reversed.has(completions[i].id)) return completions[i];
  }
  return null;
}

export function completeTask(
  task: Task, events: TaskEvent[], nowISO: string, eventId: string, localDate?: string
): { task: Task; events: TaskEvent[]; changed: boolean; claim?: TaskEvent } {
  const noop = { task, events, changed: false };
  if (task.status === 'archived' || task.status === 'cancelled') return noop;
  if (task.recurrence) {
    if (task.status !== 'active') return noop;
    if (!localDate || !isScheduledOn(task.recurrence, task.createdAt.slice(0, 10), localDate)) return noop;
  } else if (task.status !== 'active') return noop;
  const key = instanceKey(task, localDate);
  if (!key || netCompleted(events, key)) return noop;
  const ev: TaskEvent = {
    id: eventId, profileId: task.profileId, taskId: task.id,
    type: 'task_completed', occurredAt: nowISO, idempotencyKey: key
  };
  const next: Task = task.recurrence
    ? { ...task, updatedAt: nowISO }
    : { ...task, status: 'completed', completedAt: nowISO, updatedAt: nowISO };
  return { task: next, events: [...events, ev], changed: true, claim: ev };
}

export function undoCompletion(
  task: Task, events: TaskEvent[], nowISO: string, eventId: string, localDate?: string
): { task: Task; events: TaskEvent[]; changed: boolean; reversal?: TaskEvent } {
  const noop = { task, events, changed: false };
  const key = instanceKey(task, localDate);
  if (!key) return noop;
  const orig = netCompleted(events, key);
  if (!orig) return noop;
  const rev: TaskEvent = {
    id: eventId, profileId: task.profileId, taskId: task.id,
    type: 'task_completion_reversed', occurredAt: nowISO,
    idempotencyKey: 'reversal:' + orig.id, reversalOf: orig.id
  };
  let next: Task = { ...task, updatedAt: nowISO };
  if (!task.recurrence && task.status === 'completed') {
    next = { ...next, status: 'active' };
    delete next.completedAt;
  }
  return { task: next, events: [...events, rev], changed: true, reversal: rev };
}

export function netCompletionCount(events: TaskEvent[], taskId: string): number {
  const mine = events.filter((e) => e.taskId === taskId);
  const done = mine.filter((e) => e.type === 'task_completed').length;
  const reversed = mine.filter((e) => e.type === 'task_completion_reversed').length;
  return done - reversed;
}

export function taskHistory(events: TaskEvent[], taskId: string): TaskEvent[] {
  return events
    .filter((e) => e.taskId === taskId)
    .sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : a.occurredAt > b.occurredAt ? -1 : a.id < b.id ? 1 : -1));
}

export function instancesBetween(task: Task, from: string, to: string): string[] {
  if (!task.recurrence || !isLocalDate(from) || !isLocalDate(to)) return [];
  const created = task.createdAt.slice(0, 10);
  const out: string[] = [];
  let d = from;
  for (let i = 0; i < MAX_DAYS && d <= to; i++) {
    if (isScheduledOn(task.recurrence, created, d)) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}
`,
  'tests/unit/domain/task.test.ts': `import { describe, expect, it } from 'vitest';
import {
  archiveTask, cancelTask, completeTask, countsAsMissed, createTask, editTask,
  instancesBetween, isScheduledOn, netCompletionCount, taskHistory, undoCompletion
} from '../../../src/domain/task/task';
import type { Task, TaskDraft } from '../../../src/domain/task/types';

const NOW = '2026-12-10T08:00:00.000Z';
const LATER = '2026-12-11T08:00:00.000Z';
const draft = (over: Partial<TaskDraft> = {}): TaskDraft => ({ title: 'Задача', ...over });
const mk = (over: Partial<TaskDraft> = {}): Task => createTask('t1', 'p1', draft(over), NOW);

describe('domain/task', () => {
  it('валидация создания', () => {
    expect(() => mk({ title: '  ' })).toThrow();
    expect(() => mk({ priority: 4 as Task['priority'] })).toThrow();
    expect(() => mk({ difficulty: 0 as Task['difficulty'] })).toThrow();
    expect(() => mk({ dueAt: 'не дата' })).toThrow();
    expect(() => mk({ recurrence: { kind: 'weekdays', days: [] } })).toThrow();
    expect(() => mk({ recurrence: { kind: 'everyNDays', n: 0 } })).toThrow();
  });

  it('одноразовое выполнение: claim один раз, повтор не плодит событий', () => {
    const first = completeTask(mk(), [], NOW, 'e1');
    expect(first.changed).toBe(true);
    expect(first.claim?.idempotencyKey).toBe('task:t1:once');
    expect(first.task.status).toBe('completed');
    const second = completeTask(first.task, first.events, LATER, 'e2');
    expect(second.changed).toBe(false);
    expect(second.events.length).toBe(1);
  });

  it('отмена выполнения: корректирующее событие и возврат в active', () => {
    const done = completeTask(mk(), [], NOW, 'e1');
    const un = undoCompletion(done.task, done.events, LATER, 'e2');
    expect(un.changed).toBe(true);
    expect(un.reversal?.reversalOf).toBe('e1');
    expect(un.task.status).toBe('active');
    expect(un.task.completedAt).toBeUndefined();
    expect(netCompletionCount(un.events, 't1')).toBe(0);
    const again = undoCompletion(un.task, un.events, LATER, 'e3');
    expect(again.changed).toBe(false);
    expect(again.events.length).toBe(2);
  });

  it('повторяющаяся daily: идемпотентно в день, отдельные экземпляры по дням', () => {
    const t = mk({ recurrence: { kind: 'daily' } });
    const a = completeTask(t, [], NOW, 'e1', '2026-12-10');
    const dup = completeTask(a.task, a.events, NOW, 'e2', '2026-12-10');
    expect(dup.changed).toBe(false);
    const b = completeTask(a.task, a.events, LATER, 'e3', '2026-12-11');
    expect(b.changed).toBe(true);
    expect(b.task.status).toBe('active');
    expect(netCompletionCount(b.events, 't1')).toBe(2);
  });

  it('weekdays: выполнение в незапланированный день отклоняется', () => {
    const t = mk({ recurrence: { kind: 'weekdays', days: [1, 3, 5] } });
    expect(completeTask(t, [], NOW, 'e1', '2026-12-09').changed).toBe(true);
    expect(completeTask(t, [], NOW, 'e2', '2026-12-10').changed).toBe(false);
  });

  it('everyNDays: расписание и экземпляры', () => {
    const t = mk({ recurrence: { kind: 'everyNDays', n: 3 } });
    expect(isScheduledOn({ kind: 'everyNDays', n: 3 }, '2026-12-10', '2026-12-13')).toBe(true);
    expect(isScheduledOn({ kind: 'everyNDays', n: 3 }, '2026-12-10', '2026-12-12')).toBe(false);
    expect(instancesBetween(t, '2026-12-10', '2026-12-16')).toEqual(['2026-12-10', '2026-12-13', '2026-12-16']);
  });

  it('отменённая не считается пропущенной, просроченная active — считается', () => {
    const due = mk({ dueAt: '2026-12-09T00:00:00.000Z' });
    expect(countsAsMissed(due, '2026-12-10')).toBe(true);
    expect(countsAsMissed(cancelTask(due, NOW).task, '2026-12-10')).toBe(false);
    expect(countsAsMissed(completeTask(due, [], NOW, 'e1').task, '2026-12-10')).toBe(false);
  });

  it('архив сохраняет историю и блокирует новые выполнения', () => {
    const done = completeTask(mk(), [], NOW, 'e1');
    const arch = archiveTask(done.task, LATER);
    expect(arch.task.status).toBe('archived');
    expect(completeTask(arch.task, done.events, LATER, 'e2').changed).toBe(false);
    expect(done.events.length).toBe(1);
    expect(netCompletionCount(done.events, 't1')).toBe(1);
  });

  it('правка: валидация и запрет после архива', () => {
    const t = mk();
    const e = editTask(t, { title: 'Новое', priority: 1 }, LATER);
    expect(e.changed).toBe(true);
    expect(e.task.title).toBe('Новое');
    expect(() => editTask(t, { title: ' ' }, LATER)).toThrow();
    expect(editTask(archiveTask(t, LATER).task, { title: 'Взлом' }, LATER).changed).toBe(false);
  });

  it('история сортируется по свежести и учитывает отмены', () => {
    const a = completeTask(mk(), [], NOW, 'e1');
    const b = undoCompletion(a.task, a.events, LATER, 'e2');
    expect(taskHistory(b.events, 't1').map((e) => e.id)).toEqual(['e2', 'e1']);
    expect(netCompletionCount(b.events, 't1')).toBe(0);
  });

  it('отмена выполнения повторяющейся убирает только экземпляр дня', () => {
    const t = mk({ recurrence: { kind: 'daily' } });
    const a = completeTask(t, [], NOW, 'e1', '2026-12-10');
    const b = completeTask(a.task, a.events, LATER, 'e2', '2026-12-11');
    const un = undoCompletion(b.task, b.events, LATER, 'e3', '2026-12-10');
    expect(un.changed).toBe(true);
    expect(netCompletionCount(un.events, 't1')).toBe(1);
    expect(completeTask(un.task, un.events, LATER, 'e4', '2026-12-10').changed).toBe(true);
  });

  it('instancesBetween для одноразовой пуст, для weekdays корректен', () => {
    expect(instancesBetween(mk(), '2026-12-07', '2026-12-13')).toEqual([]);
    const w = mk({ recurrence: { kind: 'weekdays', days: [1, 3, 5] } });
    expect(instancesBetween(w, '2026-12-07', '2026-12-13')).toEqual(['2026-12-07', '2026-12-09', '2026-12-11']);
  });
});
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('Модуль domain/task создан: 4 файла.');