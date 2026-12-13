import { describe, expect, it } from 'vitest';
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

    it('единственный профиль удалить можно: переключаться некуда', () => {
    const only = mk('p1');
    const plan = planProfileDeletion([only], 'p1', 'p1', true);
    expect(plan.profileId).toBe('p1');
    expect(plan.exportRecommended).toBe(true);
  });

  it('активный удалить можно, если остальные архивные', () => {
    const active = mk('p1');
    const archived = archiveProfile(mk('p2'), LATER).profile;
    expect(() => planProfileDeletion([active, archived], 'p1', 'p1', true)).not.toThrow();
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
