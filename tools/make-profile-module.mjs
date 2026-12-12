import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/domain/profile/types.ts': `export type ProfileLanguage = 'ru' | 'en';
export type ProfileTheme = 'dark' | 'oled' | 'light';
export type WeekStart = 0 | 1;

export interface ProfileSettings {
  language: ProfileLanguage;
  theme: ProfileTheme;
  weekStartsOn: WeekStart;
  timezone: string;
}

export interface Profile {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
  archivedAt?: string;
  settings: ProfileSettings;
}

export interface ProfileDraft { name: string; settings?: Partial<ProfileSettings> }
export interface ProfilePatch { name?: string; settings?: Partial<ProfileSettings> }

export interface ProfileDeletionPlan {
  profileId: string;
  exportRecommended: boolean;
  purgeEntitiesOfProfile: string;
}

export interface DemoResetPlan {
  profileId: string;
  purgeEntitiesOfProfile: string;
  reseedDemo: boolean;
}

export interface Owned { profileId: string }
`,
  'src/domain/profile/profile.ts': `import type {
  DemoResetPlan, Owned, Profile, ProfileDeletionPlan, ProfileDraft, ProfilePatch, ProfileSettings
} from './types';
import { localDateInZone } from '../../shared/utils/time';

export const DEFAULT_SETTINGS: ProfileSettings = {
  language: 'ru', theme: 'dark', weekStartsOn: 1, timezone: 'UTC'
};
const NAME_MAX = 40;

export function validateSettings(s: ProfileSettings, nowISO: string): ProfileSettings {
  if (s.language !== 'ru' && s.language !== 'en') throw new Error('language must be ru|en');
  if (s.theme !== 'dark' && s.theme !== 'oled' && s.theme !== 'light') throw new Error('theme must be dark|oled|light');
  if (s.weekStartsOn !== 0 && s.weekStartsOn !== 1) throw new Error('weekStartsOn must be 0|1');
  localDateInZone(nowISO, s.timezone);
  return { ...s };
}

function mergeSettings(base: ProfileSettings, patch: Partial<ProfileSettings> | undefined, nowISO: string): ProfileSettings {
  return validateSettings({ ...base, ...patch }, nowISO);
}

function cleanName(name: string): string {
  const n = name.trim();
  if (!n) throw new Error('Profile name is required');
  if (n.length > NAME_MAX) throw new Error('Profile name too long');
  return n;
}

export function createProfile(id: string, draft: ProfileDraft, nowISO: string): Profile {
  return {
    id,
    name: cleanName(draft.name),
    createdAt: nowISO,
    updatedAt: nowISO,
    isDemo: false,
    settings: mergeSettings(DEFAULT_SETTINGS, draft.settings, nowISO)
  };
}

export function createDemoProfile(id: string, nowISO: string): Profile {
  return { ...createProfile(id, { name: 'Demo' }, nowISO), isDemo: true };
}

export function updateProfile(profile: Profile, patch: ProfilePatch, nowISO: string): { profile: Profile; changed: boolean } {
  if (profile.archivedAt) return { profile, changed: false };
  const name = patch.name !== undefined ? cleanName(patch.name) : profile.name;
  const settings = mergeSettings(profile.settings, patch.settings, nowISO);
  const changed = name !== profile.name || JSON.stringify(settings) !== JSON.stringify(profile.settings);
  if (!changed) return { profile, changed: false };
  return { profile: { ...profile, name, settings, updatedAt: nowISO }, changed: true };
}

export function archiveProfile(profile: Profile, nowISO: string): { profile: Profile; changed: boolean } {
  if (profile.archivedAt) return { profile, changed: false };
  return { profile: { ...profile, archivedAt: nowISO, updatedAt: nowISO }, changed: true };
}

export function restoreProfile(profile: Profile, nowISO: string): { profile: Profile; changed: boolean } {
  if (!profile.archivedAt) return { profile, changed: false };
  const next: Profile = { ...profile, updatedAt: nowISO };
  delete next.archivedAt;
  return { profile: next, changed: true };
}

export function selectActiveProfile(
  profiles: Profile[], activeId: string, targetId: string
): { activeId: string; changed: boolean } {
  if (targetId === activeId) return { activeId, changed: false };
  const t = profiles.find((p) => p.id === targetId);
  if (!t) throw new Error('Unknown profile');
  if (t.archivedAt) throw new Error('Cannot switch to an archived profile');
  return { activeId: targetId, changed: true };
}

export function planProfileDeletion(
  profiles: Profile[], activeId: string, targetId: string, confirmed: boolean
): ProfileDeletionPlan {
  if (!confirmed) throw new Error('Explicit confirmation required to delete a profile');
  const t = profiles.find((p) => p.id === targetId);
  if (!t) throw new Error('Unknown profile');
  if (targetId === activeId) throw new Error('Switch to another profile before deleting the active one');
  return { profileId: targetId, exportRecommended: true, purgeEntitiesOfProfile: targetId };
}

export function planDemoReset(profile: Profile): DemoResetPlan {
  if (!profile.isDemo) throw new Error('Only demo profiles can be reset');
  return { profileId: profile.id, purgeEntitiesOfProfile: profile.id, reseedDemo: true };
}

export function scopeToProfile<T extends Owned>(items: T[], profileId: string): T[] {
  return items.filter((i) => i.profileId === profileId);
}

export function listProfiles(profiles: Profile[]): Profile[] {
  return [...profiles].sort((a, b) => {
    const aa = a.archivedAt ? 1 : 0;
    const bb = b.archivedAt ? 1 : 0;
    if (aa !== bb) return aa - bb;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
    return a.id < b.id ? -1 : 1;
  });
}
`,
  'tests/unit/domain/profile.test.ts': `import { describe, expect, it } from 'vitest';
import {
  archiveProfile, createDemoProfile, createProfile, DEFAULT_SETTINGS, listProfiles,
  planDemoReset, planProfileDeletion, restoreProfile, scopeToProfile,
  selectActiveProfile, updateProfile
} from '../../../src/domain/profile/profile';
import type { Owned, Profile } from '../../../src/domain/profile/types';

const NOW = '2026-12-10T08:00:00.000Z';
const LATER = '2026-12-11T08:00:00.000Z';
const mk = (id: string, name = 'Профиль'): Profile => createProfile(id, { name }, NOW);

describe('domain/profile', () => {
  it('создание: дефолты настроек и валидация имени', () => {
    const p = mk('p1', '  Марк  ');
    expect(p.name).toBe('Марк');
    expect(p.settings).toEqual(DEFAULT_SETTINGS);
    expect(p.isDemo).toBe(false);
    expect(() => createProfile('p', { name: '  ' }, NOW)).toThrow();
    expect(() => createProfile('p', { name: 'x'.repeat(41) }, NOW)).toThrow();
  });

  it('валидация настроек: язык, тема, начало недели, таймзона', () => {
    expect(() => createProfile('p', { name: 'x', settings: { language: 'de' as 'ru' } }, NOW)).toThrow();
    expect(() => createProfile('p', { name: 'x', settings: { theme: 'neon' as 'dark' } }, NOW)).toThrow();
    expect(() => createProfile('p', { name: 'x', settings: { weekStartsOn: 2 as 0 } }, NOW)).toThrow();
    expect(() => createProfile('p', { name: 'x', settings: { timezone: 'Mars/Olympus' } }, NOW)).toThrow();
    const ok = createProfile('p', { name: 'x', settings: { theme: 'oled', timezone: 'Europe/Moscow' } }, NOW);
    expect(ok.settings.theme).toBe('oled');
    expect(ok.settings.language).toBe('ru');
  });

  it('два независимых профиля: данные не смешиваются', () => {
    const a = mk('p1'); const b = mk('p2');
    const entities: Owned[] = [{ profileId: 'p1' }, { profileId: 'p1' }, { profileId: 'p2' }];
    expect(scopeToProfile(entities, a.id).length).toBe(2);
    expect(scopeToProfile(entities, b.id).length).toBe(1);
    expect(scopeToProfile(entities, 'p9').length).toBe(0);
  });

  it('переключение меняет только activeId, данные нетронуты', () => {
    const profiles = [mk('p1'), mk('p2')];
    const entities: Owned[] = [{ profileId: 'p1' }, { profileId: 'p2' }];
    const snapP = JSON.stringify(profiles); const snapE = JSON.stringify(entities);
    const r = selectActiveProfile(profiles, 'p1', 'p2');
    expect(r).toEqual({ activeId: 'p2', changed: true });
    expect(JSON.stringify(profiles)).toBe(snapP);
    expect(JSON.stringify(entities)).toBe(snapE);
    expect(selectActiveProfile(profiles, 'p2', 'p2').changed).toBe(false);
  });

  it('нельзя выбрать архивный или неизвестный профиль', () => {
    const archived = archiveProfile(mk('p2'), LATER).profile;
    const profiles = [mk('p1'), archived];
    expect(() => selectActiveProfile(profiles, 'p1', 'p2')).toThrow();
    expect(() => selectActiveProfile(profiles, 'p1', 'p9')).toThrow();
  });

  it('правка имени и настроек: changed, no-op, архив закрыт', () => {
    const p = mk('p1');
    const e = updateProfile(p, { name: 'Новое', settings: { theme: 'light' } }, LATER);
    expect(e.changed).toBe(true);
    expect(e.profile.settings.theme).toBe('light');
    expect(e.profile.settings.weekStartsOn).toBe(1);
    expect(updateProfile(e.profile, { name: 'Новое', settings: { theme: 'light' } }, LATER).changed).toBe(false);
    expect(updateProfile(archiveProfile(p, LATER).profile, { name: 'Взлом' }, LATER).changed).toBe(false);
  });

  it('архив и восстановление идемпотентны', () => {
    const p = mk('p1');
    const a = archiveProfile(p, LATER);
    expect(a.changed).toBe(true);
    expect(archiveProfile(a.profile, LATER).changed).toBe(false);
    const r = restoreProfile(a.profile, LATER);
    expect(r.changed).toBe(true);
    expect(r.profile.archivedAt).toBeUndefined();
    expect(restoreProfile(r.profile, LATER).changed).toBe(false);
  });

  it('удаление: подтверждение обязательно, экспорт предлагается, только целевой id', () => {
    const profiles = [mk('p1'), mk('p2')];
    expect(() => planProfileDeletion(profiles, 'p1', 'p2', false)).toThrow();
    const plan = planProfileDeletion(profiles, 'p1', 'p2', true);
    expect(plan.profileId).toBe('p2');
    expect(plan.purgeEntitiesOfProfile).toBe('p2');
    expect(plan.exportRecommended).toBe(true);
    expect(scopeToProfile([{ profileId: 'p1' }], plan.purgeEntitiesOfProfile).length).toBe(0);
  });

  it('активный профиль удалить нельзя, неизвестный — тоже', () => {
    const profiles = [mk('p1'), mk('p2')];
    expect(() => planProfileDeletion(profiles, 'p1', 'p1', true)).toThrow();
    expect(() => planProfileDeletion(profiles, 'p1', 'p9', true)).toThrow();
  });

  it('демо-сброс только для демо и только его данные', () => {
    const demo = createDemoProfile('d1', NOW);
    const main = mk('p1');
    expect(demo.isDemo).toBe(true);
    expect(() => planDemoReset(main)).toThrow();
    const plan = planDemoReset(demo);
    expect(plan.purgeEntitiesOfProfile).toBe('d1');
    expect(plan.reseedDemo).toBe(true);
    const mainEntities: Owned[] = [{ profileId: 'p1' }];
    expect(scopeToProfile(mainEntities, plan.purgeEntitiesOfProfile).length).toBe(0);
  });

  it('listProfiles: активные первыми, стабильный порядок', () => {
    const a = mk('p1'); const b = mk('p2');
    const arch = archiveProfile(mk('p3'), LATER).profile;
    expect(listProfiles([arch, b, a]).map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('детерминизм: метки времени только инъектированные', () => {
    const x = createProfile('p1', { name: 'X' }, NOW);
    const y = createProfile('p1', { name: 'X' }, NOW);
    expect(x).toEqual(y);
    expect(x.updatedAt).toBe(NOW);
    expect(updateProfile(x, { name: 'Y' }, LATER).profile.updatedAt).toBe(LATER);
  });
});
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('Модуль domain/profile создан: 3 файла.');