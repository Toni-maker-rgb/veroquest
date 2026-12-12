import { describe, expect, it } from 'vitest';
import {
  allStepsDone, cancelQuest, completeQuest, completeStep, createQuest, editQuest,
  expireIfDue, questFromTemplate, questHistory, QUEST_TEMPLATES, startQuest,
  syncLinkedTasks, undoStep
} from '../../../src/domain/quest/quest';
import type { Quest, QuestDraft } from '../../../src/domain/quest/types';

const NOW = '2026-12-10T08:00:00.000Z';
const LATER = '2026-12-11T08:00:00.000Z';
const draft = (over: Partial<QuestDraft> = {}): QuestDraft => ({
  title: 'Квест', difficulty: 2, rewardXp: 80,
  steps: [{ id: 's1', title: 'Шаг 1' }, { id: 's2', title: 'Шаг 2' }],
  ...over
});
const mk = (over: Partial<QuestDraft> = {}): Quest => createQuest('q1', 'p1', draft(over), NOW);
const active = (over: Partial<QuestDraft> = {}): Quest => startQuest(mk(over), NOW).quest;
const bothDone = (over: Partial<QuestDraft> = {}): Quest => {
  let q = active(over);
  q = completeStep(q, 's1', NOW).quest;
  q = completeStep(q, 's2', NOW).quest;
  return q;
};

describe('domain/quest', () => {
  it('валидация создания', () => {
    expect(() => mk({ title: '  ' })).toThrow();
    expect(() => mk({ difficulty: 6 as Quest['difficulty'] })).toThrow();
    expect(() => mk({ rewardXp: -1 })).toThrow();
    expect(() => mk({ steps: [{ id: 's1', title: 'a' }, { id: 's1', title: 'b' }] })).toThrow();
    expect(() => mk({ steps: [{ id: 's1', title: ' ' }] })).toThrow();
    expect(() => mk({ startsAt: LATER, endsAt: NOW })).toThrow();
  });

  it('start идемпотентен, терминальные статусы неприкосновенны', () => {
    const q = mk();
    const a = startQuest(q, NOW);
    expect(a.changed).toBe(true);
    expect(startQuest(a.quest, LATER).changed).toBe(false);
    const done = completeQuest(bothDone(), NOW).quest;
    expect(startQuest(done, LATER).changed).toBe(false);
    expect(cancelQuest(done, LATER).changed).toBe(false);
  });

  it('шаги: только active, идемпотентно, undo до завершения', () => {
    const q = mk();
    expect(completeStep(q, 's1', NOW).changed).toBe(false);
    let a = active();
    const once = completeStep(a, 's1', NOW);
    expect(once.changed).toBe(true);
    expect(completeStep(once.quest, 's1', LATER).changed).toBe(false);
    a = once.quest;
    const undone = undoStep(a, 's1', LATER);
    expect(undone.changed).toBe(true);
    expect(undone.quest.steps[0].completedAt).toBeUndefined();
    expect(undoStep(undone.quest, 's1', LATER).changed).toBe(false);
  });

  it('награда один раз: claim только при переходе, ключ стабилен', () => {
    const partial = completeStep(active(), 's1', NOW).quest;
    expect(completeQuest(partial, NOW).claim).toBeUndefined();
    const first = completeQuest(bothDone(), NOW);
    expect(first.changed).toBe(true);
    expect(first.claim?.idempotencyKey).toBe('quest:q1');
    expect(first.claim?.points).toBe(80);
    const second = completeQuest(first.quest, LATER);
    expect(second.changed).toBe(false);
    expect(second.claim).toBeUndefined();
    expect(second.quest.completedAt).toBe(NOW);
  });

  it('отмена без награды, история сохраняет завершённые', () => {
    const c = cancelQuest(active(), NOW);
    expect(c.changed).toBe(true);
    expect(c.quest.status).toBe('failed');
    const done = completeQuest(bothDone(), NOW).quest;
    const hist = questHistory([c.quest, done, mk()]);
    expect(hist.length).toBe(2);
    expect(hist[0].id).toBe(done.id);
  });

  it('просрочка: только active с прошедшим endsAt', () => {
    const due = active({ endsAt: NOW });
    expect(expireIfDue(due, LATER).expired).toBe(true);
    expect(expireIfDue(due, LATER).quest.status).toBe('failed');
    expect(expireIfDue(active({ endsAt: LATER }), NOW).expired).toBe(false);
    expect(expireIfDue(mk({ endsAt: NOW }), LATER).expired).toBe(false);
  });

  it('без явного правила связанные задачи не двигают квест', () => {
    const q = active({ steps: [{ id: 's1', title: 'a', linkedTaskId: 't1' }] });
    const r = syncLinkedTasks(q, ['t1'], NOW);
    expect(r.changed).toBe(false);
    expect(r.quest.steps[0].completedAt).toBeUndefined();
  });

  it('с явным правилом: шаги закрываются, claim при полном закрытии', () => {
    const q = active({
      autoComplete: true,
      steps: [{ id: 's1', title: 'a', linkedTaskId: 't1' }, { id: 's2', title: 'b', linkedTaskId: 't2' }]
    });
    const partial = syncLinkedTasks(q, ['t1'], NOW);
    expect(partial.changed).toBe(true);
    expect(partial.claim).toBeUndefined();
    const full = syncLinkedTasks(partial.quest, ['t2'], LATER);
    expect(full.quest.status).toBe('completed');
    expect(full.claim?.idempotencyKey).toBe('quest:q1');
    expect(syncLinkedTasks(full.quest, ['t1', 't2'], LATER).changed).toBe(false);
  });

  it('правка только до завершения', () => {
    const e = editQuest(active(), { title: 'Новое имя' }, LATER);
    expect(e.changed).toBe(true);
    expect(e.quest.title).toBe('Новое имя');
    const done = completeQuest(bothDone(), NOW).quest;
    expect(editQuest(done, { title: 'Взлом' }, LATER).changed).toBe(false);
    expect(() => editQuest(active(), { title: ' ' }, LATER)).toThrow();
  });

  it('undo шага после завершения квеста невозможен', () => {
    const done = completeQuest(bothDone(), NOW).quest;
    expect(undoStep(done, 's1', LATER).changed).toBe(false);
    expect(allStepsDone(done)).toBe(true);
  });

  it('шаблоны: инстанцирование с инъекцией ids, проверка длины', () => {
    const t = QUEST_TEMPLATES[0];
    const q = questFromTemplate(t, 'p1', { quest: 'q9', steps: ['a', 'b', 'c'] }, NOW);
    expect(q.id).toBe('q9');
    expect(q.steps.length).toBe(3);
    expect(q.status).toBe('available');
    expect(() => questFromTemplate(t, 'p1', { quest: 'q9', steps: ['a'] }, NOW)).toThrow();
  });

  it('история: только терминальные, сортировка по свежести', () => {
    const old = completeQuest(bothDone(), NOW).quest;
    const fresh = { ...cancelQuest(active(), LATER).quest, id: 'q2' };
    const hist = questHistory([old, fresh, mk()]);
    expect(hist.map((q) => q.id)).toEqual(['q2', 'q1']);
  });
});
