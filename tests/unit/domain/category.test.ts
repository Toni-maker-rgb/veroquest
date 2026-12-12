import { describe, expect, it } from 'vitest';
import {
  activeCategories, archiveCategory, assertUniqueTitle, createCategory, editCategory,
  planCategoryRemoval, seedSystemCategories, SYSTEM_SEEDS, usageCount
} from '../../../src/domain/category/category';
import type { Category, CategoryLink } from '../../../src/domain/category/types';

const NOW = '2026-12-10T08:00:00.000Z';
const LATER = '2026-12-11T08:00:00.000Z';
const mk = (over: Partial<Category> = {}): Category => ({
  ...createCategory('c1', 'p1', { title: 'Работа', icon: '💼', color: '#ABCDEF' }, NOW), ...over
});
const links = (): CategoryLink[] => [
  { entityType: 'task', entityId: 't1', categoryId: 'c1' },
  { entityType: 'habit', entityId: 'h1', categoryId: 'c1' },
  { entityType: 'goal', entityId: 'g1', categoryId: 'c2' }
];

describe('domain/category', () => {
  it('валидация создания и isSystem=false у пользовательских', () => {
    expect(() => createCategory('c', 'p', { title: '  ' }, NOW)).toThrow();
    expect(() => createCategory('c', 'p', { title: 'x'.repeat(61) }, NOW)).toThrow();
    expect(() => createCategory('c', 'p', { title: 'x', color: 'red' }, NOW)).toThrow();
    expect(() => createCategory('c', 'p', { title: 'x', icon: 'x'.repeat(17) }, NOW)).toThrow();
    const c = createCategory('c', 'p', { title: ' Работа ', color: '#ABCDEF' }, NOW);
    expect(c.title).toBe('Работа');
    expect(c.color).toBe('#abcdef');
    expect(c.isSystem).toBe(false);
  });

  it('системные сиды: на профиль, id не конфликтуют между профилями', () => {
    const a = seedSystemCategories('p1', NOW);
    const b = seedSystemCategories('p2', NOW);
    expect(a.length).toBe(SYSTEM_SEEDS.length);
    expect(a.every((c) => c.isSystem)).toBe(true);
    expect(a[0].id).toBe('p1:training');
    const ids = new Set([...a, ...b].map((c) => c.id));
    expect(ids.size).toBe(a.length + b.length);
  });

  it('уникальность имени среди активных, архивное имя переиспользуемо', () => {
    const list = [mk()];
    expect(() => assertUniqueTitle(list, 'p1', ' работа ')).toThrow();
    expect(() => assertUniqueTitle(list, 'p2', 'Работа')).not.toThrow();
    expect(() => assertUniqueTitle(list, 'p1', 'Работа', 'c1')).not.toThrow();
    const archived = archiveCategory(mk(), LATER).category;
    expect(() => assertUniqueTitle([archived], 'p1', 'Работа')).not.toThrow();
  });

  it('правка: нормализация цвета, no-op, архив не редактируется', () => {
    const c = mk();
    const e = editCategory(c, { title: 'Дело', color: '#FFF' }, LATER);
    expect(e.changed).toBe(true);
    expect(e.category.color).toBe('#fff');
    expect(editCategory(e.category, { title: 'Дело', color: '#fff' }, LATER).changed).toBe(false);
    expect(editCategory(archiveCategory(c, LATER).category, { title: 'Взлом' }, LATER).changed).toBe(false);
  });

  it('архив идемпотентен, activeCategories исключает и сортирует системные первыми', () => {
    const sys = seedSystemCategories('p1', NOW)[0];
    const user = mk();
    const arch = archiveCategory(user, LATER);
    expect(arch.changed).toBe(true);
    expect(archiveCategory(arch.category, LATER).changed).toBe(false);
    const act = activeCategories([user, sys, arch.category], 'p1');
    expect(act.map((c) => c.id)).toEqual([sys.id, user.id]);
  });

  it('keep-archived: связи остаются на архивной категории', () => {
    const ls = links();
    const r = planCategoryRemoval(mk(), ls, 'keep-archived', LATER, false);
    expect(r.category.archivedAt).toBe(LATER);
    expect(r.links).toEqual(ls);
  });

  it('uncategorize: без подтверждения отказ, с подтверждением снимаются только целевые связи', () => {
    const ls = links();
    expect(() => planCategoryRemoval(mk(), ls, 'uncategorize', LATER, false)).toThrow();
    const r = planCategoryRemoval(mk(), ls, 'uncategorize', LATER, true);
    expect(r.links.length).toBe(3);
    expect(r.links.filter((l) => 'categoryId' in l).map((l) => l.entityId)).toEqual(['g1']);
    expect(ls[0].categoryId).toBe('c1');
  });

  it('повторное удаление архивной — no-op', () => {
    const archived = archiveCategory(mk(), LATER).category;
    const ls = links();
    const r = planCategoryRemoval(archived, ls, 'uncategorize', LATER, true);
    expect(r.category).toBe(archived);
    expect(r.links).toBe(ls);
  });

  it('usageCount считает только целевую категорию', () => {
    expect(usageCount(links(), 'c1')).toBe(2);
    expect(usageCount(links(), 'c2')).toBe(1);
    expect(usageCount(links(), 'c9')).toBe(0);
  });

  it('результат удаления содержит только категорию и связи (история вне модуля)', () => {
    const r = planCategoryRemoval(mk(), links(), 'keep-archived', LATER, false);
    expect(Object.keys(r).sort()).toEqual(['category', 'links']);
  });
});
