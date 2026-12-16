import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { ProfileService } from '../../../src/application/profile/profile-service';
import type { ProfilePatch } from '../../../src/domain/profile/types';

const NOW = '2026-12-13T10:00:00.000Z';

function setup() {
  const db = createDB('test-profile-set-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  const service = new ProfileService({ db, nowISO: () => NOW, newId: () => 'p' + (++n) });
  return { db, service };
}

describe('application/ProfileService · настройки', () => {
  it('update: настройки сохраняются', async () => {
    const { db, service } = setup();
    const p = await service.create('A');
    const r = await service.update(p.id, { settings: { theme: 'oled', weekStartsOn: 0 } });
    expect(r.changed).toBe(true);
    const stored = await db.profiles.get(p.id);
    expect(stored?.settings.theme).toBe('oled');
    expect(stored?.settings.weekStartsOn).toBe(0);
    expect(stored?.settings.language).toBe('ru');
    await db.delete();
  });

  it('update: невалидная тема отклоняется и не сохраняется', async () => {
    const { db, service } = setup();
    const p = await service.create('A');
    const bad = { settings: { theme: 'pink' } } as unknown as ProfilePatch;
    await expect(service.update(p.id, bad)).rejects.toThrow();
    expect((await db.profiles.get(p.id))?.settings.theme).toBe('dark');
    await db.delete();
  });

  it('update: невалидный часовой пояс отклоняется', async () => {
    const { db, service } = setup();
    const p = await service.create('A');
    const bad = { settings: { timezone: 'Not/AZone' } } as unknown as ProfilePatch;
    await expect(service.update(p.id, bad)).rejects.toThrow();
    await db.delete();
  });

  it('update: настройки переживают переключение профилей', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    await service.update(a.id, { settings: { language: 'en', theme: 'light' } });
    await service.switch(b.id);
    await service.switch(a.id);
    const stored = await db.profiles.get(a.id);
    expect(stored?.settings.language).toBe('en');
    expect(stored?.settings.theme).toBe('light');
    await db.delete();
  });

  it('update: архивный профиль не редактируется', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    await service.archive(b.id);
    const r = await service.update(b.id, { name: 'Хак' });
    expect(r.changed).toBe(false);
    expect((await db.profiles.get(b.id))?.name).toBe('B');
    await db.delete();
  });
});