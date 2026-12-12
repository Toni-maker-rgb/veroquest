import type { Category, CategoryDraft, CategoryLink, CategoryPatch, RemovalMode } from './types';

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
