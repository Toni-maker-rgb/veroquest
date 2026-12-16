import type { AppContext } from '../../app/bootstrap';
import { button, clear, el, showError } from '../ui/dom';
import { L } from '../ui/labels';

export async function renderProfileSettingsSection(container: HTMLElement, ctx: AppContext): Promise<void> {
  const section = el('div', 'settings-section');
  section.style.marginBottom = '24px';
  section.append(el('h2', undefined, L.profileSettings));

  const body = el('div', 'profile-settings');
  section.append(body);

  async function refresh(): Promise<void> {
    clear(body);
    const id = await ctx.profiles.getActiveProfileId();
    if (!id) return;
    const profile = await ctx.db.profiles.get(id);
    if (!profile) return;

    const row = (labelText: string, control: HTMLElement): HTMLElement => {
      const line = el('div', 'profile-settings-row');
      line.style.display = 'flex';
      line.style.flexWrap = 'wrap';
      line.style.gap = '8px';
      line.style.alignItems = 'center';
      line.style.marginBottom = '8px';
      line.append(el('label', undefined, labelText), control);
      return line;
    };

    const nameInput = document.createElement('input');
    nameInput.value = profile.name;
    nameInput.placeholder = L.profileName;

    const langSelect = document.createElement('select');
    for (const v of ['ru', 'en'] as const) {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v === 'ru' ? L.langRu : L.langEn;
      if (profile.settings.language === v) opt.selected = true;
      langSelect.append(opt);
    }

    const themeSelect = document.createElement('select');
    for (const v of ['dark', 'oled', 'light'] as const) {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      if (profile.settings.theme === v) opt.selected = true;
      themeSelect.append(opt);
    }

    const weekSelect = document.createElement('select');
    for (const v of [1, 0] as const) {
      const opt = document.createElement('option');
      opt.value = String(v);
      opt.textContent = v === 1 ? L.weekMonday : L.weekSunday;
      if (profile.settings.weekStartsOn === v) opt.selected = true;
      weekSelect.append(opt);
    }

    const tzInput = document.createElement('input');
    tzInput.value = profile.settings.timezone;
    tzInput.placeholder = 'Europe/Kaliningrad';

    body.append(
      row(L.profileName, nameInput),
      row(L.language, langSelect),
      row(L.theme, themeSelect),
      row(L.weekStartsOn, weekSelect),
      row(L.timezone, tzInput)
    );

    const actions = el('div', 'profile-settings-actions');
    actions.style.display = 'flex';
    actions.style.gap = '8px';
    actions.style.flexWrap = 'wrap';

    actions.append(button(L.useSystemTimezone, 'act', async () => {
      tzInput.value = Intl.DateTimeFormat().resolvedOptions().timeZone || tzInput.value;
    }));

    actions.append(button(L.save, 'act', async () => {
      try {
        await ctx.profiles.update(profile.id, {
          name: nameInput.value,
          settings: {
            language: langSelect.value as 'ru' | 'en',
            theme: themeSelect.value as 'dark' | 'oled' | 'light',
            weekStartsOn: (weekSelect.value === '1' ? 1 : 0) as 0 | 1,
            timezone: tzInput.value
          }
        });
        await refresh();
      } catch (err) {
        showError(container, L.loadError, err);
      }
    }));

    body.append(actions);
  }

  await refresh();
  container.append(section);
}