import type { RecurrenceRule, Task, TaskDraft, TaskEvent, TaskPatch, Weekday } from './types';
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

function matchesInstance(e: TaskEvent, baseKey: string): boolean {
  return e.type === 'task_completed' &&
    (e.idempotencyKey === baseKey || e.idempotencyKey.startsWith(baseKey + '#'));
}

function activeCompletion(events: TaskEvent[], baseKey: string): TaskEvent | null {
  const reversed = new Set(
    events.filter((e) => e.type === 'task_completion_reversed' && e.reversalOf).map((e) => e.reversalOf)
  );
  const completions = events.filter((e) => matchesInstance(e, baseKey));
  for (let i = completions.length - 1; i >= 0; i--) {
    if (!reversed.has(completions[i].id)) return completions[i];
  }
  return null;
}

function nextInstanceKey(events: TaskEvent[], baseKey: string): string {
  const prior = events.filter((e) => matchesInstance(e, baseKey)).length;
  return prior === 0 ? baseKey : baseKey + '#' + (prior + 1);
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
  const baseKey = instanceKey(task, localDate);
  if (!baseKey || activeCompletion(events, baseKey)) return noop;
  const ev: TaskEvent = {
    id: eventId, profileId: task.profileId, taskId: task.id,
    type: 'task_completed', occurredAt: nowISO, idempotencyKey: nextInstanceKey(events, baseKey)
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
  const baseKey = instanceKey(task, localDate);
  if (!baseKey) return noop;
  const orig = activeCompletion(events, baseKey);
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
