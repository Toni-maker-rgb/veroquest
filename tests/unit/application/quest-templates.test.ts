import { describe, expect, it } from 'vitest';
import { QUEST_TEMPLATES, questFromTemplate } from '../../../src/domain/quest/quest';

const NOW = '2026-12-13T10:00:00.000Z';
const CYRILLIC = /^[А-Яа-яЁё0-9 ,.·—-]+$/;

describe('domain/quest templates', () => {
  it('шаблоны есть, id уникальны', () => {
    expect(QUEST_TEMPLATES.length).toBeGreaterThanOrEqual(2);
    const ids = QUEST_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('заголовки и описания — читаемая кириллица, без кракозябр', () => {
    for (const t of QUEST_TEMPLATES) {
      expect(t.title, 'title: ' + t.id).toMatch(CYRILLIC);
      if (t.description) expect(t.description, 'description: ' + t.id).toMatch(CYRILLIC);
      for (const s of t.steps) expect(s.title, 'step in ' + t.id).toMatch(CYRILLIC);
    }
  });

  it('точные заголовки шаблонов', () => {
    const first = QUEST_TEMPLATES.find((t) => t.id === 'tpl-first-week');
    const deep = QUEST_TEMPLATES.find((t) => t.id === 'tpl-deep-work');
    expect(first?.title).toBe('Первая неделя');
    expect(first?.steps.map((s) => s.title)).toEqual([
      'Завести профиль', 'Выполнить первое задание', 'Отметить привычку'
    ]);
    expect(deep?.title).toBe('Глубокая работа');
    expect(deep?.description).toBe('Три фокус-сессии по 25 минут');
  });

  it('questFromTemplate переносит текст без искажений', () => {
    const tpl = QUEST_TEMPLATES.find((t) => t.id === 'tpl-deep-work');
    if (!tpl) throw new Error('template missing');
    const q = questFromTemplate(
      tpl, 'p1',
      { quest: 'q1', steps: tpl.steps.map((_, i) => 's' + i) },
      NOW
    );
    expect(q.title).toBe('Глубокая работа');
    expect(q.steps.map((s) => s.title)).toEqual(['Сессия 1', 'Сессия 2', 'Сессия 3']);
    expect(q.rewardXp).toBe(120);
  });
});