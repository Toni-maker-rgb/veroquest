import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/domain/category/types.ts': `export interface Category {
  id: string;
  profileId: string;
  title: string;
  icon?: string;
  color?: string;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export interface CategoryDraft { title: string; icon?: string; color?: string }
export interface CategoryPatch { title?: string; icon?: string; color?: string }

export type LinkEntityType = 'task' | 'habit' | 'goal' | 'quest';

export interface CategoryLink {
  entityType: LinkEntityType;
  entityId: string;
  categoryId?: string;
}

export type RemovalMode = 'keep-archived' | 'uncategorize';
`,
  'src/domain/category/category.ts': `import type { Category, CategoryDraft, CategoryLink, CategoryPatch, RemovalMode } from './types';

const TITLE_MAX = 60;
const ICON_MAX = 16;
const COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export interface SystemSeed { key: string; title: string; icon: string; color: string }

export const SYSTEM_SEEDS: SystemSeed[] = [
  { key: 'training', title: 'Тренировки', icon: '🏋️', color: '#ff5c7a' },
  { key: 'finance', title: 'Финансы', icon: '💰', color: '#ffb020' },
  { key: 'reading', title: 'Чтение', icon: '📖', color: '#4da3ff' },
  { key: 'health', title: 'Здоровье', icon: '❤️', color: '#2dd4a0' },
  { key: 'study', title: 'Учёба', icon: '🎓', color: '#b07cff' },
  { key: 'life', title: 'Жизнь', icon: '🌿', color: '#8bd450' }
];

const normTitle = (t: string): string => t.trim().toLowerCase();

export function validateTitle(title: string): string {
  const t = title.trim();
  if (!t) throw new Error('Category title is required');
  if (t.length > TITLE_MAX) throw new Error('Category title too long');
  return t;
}

function validateIcon(icon?: string): string | undefined {
  if (icon === undefined) return undefined;
  if (icon.length > ICON_MAX) throw new Error('Category icon too long');
  return icon;
}

function validateColor(color?: string): string | undefined {
  if (color === undefined) return undefined;
  if (!COLOR_RE.test(color)) throw new Error('Category color must be #rgb or #rrggbb');
  return color.toLowerCase();
}

export function createCategory(id: string, profileId: string, draft: CategoryDraft, nowISO: string): Category {
  return {
    id, profileId,
    title: validateTitle(draft.title),
    icon: validateIcon(draft.icon),
    color: validateColor(draft.color),
    isSystem: false,
    createdAt: nowISO,
    updatedAt: nowISO
  };
}

export function seedSystemCategories(profileId: string, nowISO: string): Category[] {
  return SYSTEM_SEEDS.map((s) => ({
    id: profileId + ':' + s.key,
    profileId,
    title: s.title,
    icon: s.icon,
    color: s.color,
    isSystem: true,
    createdAt: nowISO,
    updatedAt: nowISO
  }));
}

export function assertUniqueTitle(categories: Category[], profileId: string, title: string, excludeId?: string): void {
  const n = normTitle(title);
  const clash = categories.some((c) =>
    c.profileId === profileId && !c.archivedAt && c.id !== excludeId && normTitle(c.title) === n);
  if (clash) throw new Error('Category title must be unique among active');
}

export function editCategory(category: Category, patch: CategoryPatch, nowISO: string): { category: Category; changed: boolean } {
  if (category.archivedAt) return { category, changed: false };
  const title = patch.title !== undefined ? validateTitle(patch.title) : category.title;
  const icon = patch.icon !== undefined ? validateIcon(patch.icon) : category.icon;
  const color = patch.color !== undefined ? validateColor(patch.color) : category.color;
  if (title === category.title && icon === category.icon && color === category.color) return { category, changed: false };
  return { category: { ...category, title, icon, color, updatedAt: nowISO }, changed: true };
}

export function archiveCategory(category: Category, nowISO: string): { category: Category; changed: boolean } {
  if (category.archivedAt) return { category, changed: false };
  return { category: { ...category, archivedAt: nowISO, updatedAt: nowISO }, changed: true };
}

export function activeCategories(categories: Category[], profileId: string): Category[] {
  return categories
    .filter((c) => c.profileId === profileId && !c.archivedAt)
    .sort((a, b) => (a.isSystem === b.isSystem ? a.title.localeCompare(b.title) : a.isSystem ? -1 : 1));
}

export function usageCount(links: CategoryLink[], categoryId: string): number {
  return links.filter((l) => l.categoryId === categoryId).length;
}

export function planCategoryRemoval(
  category: Category, links: CategoryLink[], mode: RemovalMode, nowISO: string, confirmed: boolean
): { category: Category; links: CategoryLink[] } {
  if (category.archivedAt) return { category, links };
  if (mode === 'uncategorize' && !confirmed) throw new Error('Explicit confirmation required to uncategorize links');
  const archived = archiveCategory(category, nowISO).category;
  if (mode === 'keep-archived') return { category: archived, links };
  const next = links.map((l) => (l.categoryId === category.id ? { entityType: l.entityType, entityId: l.entityId } : l));
  return { category: archived, links: next };
}
`,
  'tests/unit/domain/category.test.ts': `import { describe, expect, it } from 'vitest';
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
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('Модуль domain/category создан: 3 файла.');