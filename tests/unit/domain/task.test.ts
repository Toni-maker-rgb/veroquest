import { describe, expect, it } from 'vitest';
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
