import type { AppContext } from '../../app/bootstrap';
import type { Profile } from '../../domain/profile/types';
import { badge, button, clear, el, showError } from '../ui/dom';
import { L } from '../ui/labels';
import { downloadBackup } from './backup';

export async function renderProfilesSection(container: HTMLElement, ctx: AppContext): Promise<void> {
  const section = el('div', 'settings-section');
  section.style.marginBottom = '24px';
  section.append(el('h2', undefined, L.profiles));

  const list = el('div', 'profile-list');
  section.append(list);

  async function refresh(): Promise<void> {
    clear(list);
    const activeId = await ctx.profiles.getActiveProfileId();
    const profiles = await ctx.profiles.list();
    for (const p of profiles) list.append(row(p, p.id === activeId));
  }

  async function deleteFlow(p: Profile, isActive: boolean): Promise<void> {
    if (isActive) {
      alert(L.switchBeforeDelete);
      return;
    }
    if (!confirm(L.confirmDelete)) return;
    if (confirm(L.exportBeforeDelete)) {
      try {
        await downloadBackup(ctx);
      } catch (err) {
        showError(container, L.loadError, err);
        return;
      }
    }
    if (!confirm(L.confirmDeleteReally)) return;
    try {
      await ctx.profiles.delete(p.id, true);
      await refresh();
    } catch (err) {
      showError(container, L.loadError, err);
    }
  }

  function row(p: Profile, isActive: boolean): HTMLElement {
    const line = el('div', 'profile-row');
    line.style.display = 'flex';
    line.style.flexWrap = 'wrap';
    line.style.gap = '8px';
    line.style.alignItems = 'center';
    line.style.marginBottom = '8px';

    line.append(el('strong', undefined, p.name));
    if (isActive) line.append(badge(L.activeBadge, 'today'));
    if (p.isDemo) line.append(badge(L.demoBadge, 'done'));
    if (p.archivedAt) line.append(badge(L.archivedBadge, 'overdue'));

    if (!isActive && !p.archivedAt) {
      line.append(button(L.switchTo, 'act', async () => {
        await ctx.profiles.switch(p.id);
        window.location.reload();
      }));
    }

    if (!p.archivedAt) {
      line.append(button(L.rename, 'act', async () => {
        const name = prompt(L.profileName, p.name);
        if (name === null) return;
        try {
          await ctx.profiles.update(p.id, { name });
          await refresh();
        } catch (err) {
          showError(container, L.loadError, err);
        }
      }));
      line.append(button(L.archive, 'act', async () => {
        try {
          await ctx.profiles.archive(p.id);
          await refresh();
        } catch (err) {
          showError(container, L.loadError, err);
        }
      }));
    } else {
      line.append(button(L.restore, 'act', async () => {
        try {
          await ctx.profiles.restore(p.id);
          await refresh();
        } catch (err) {
          showError(container, L.loadError, err);
        }
      }));
    }

    if (p.isDemo) {
      line.append(button(L.resetDemo, 'act', async () => {
        if (!confirm(L.confirmDelete)) return;
        try {
          await ctx.profiles.resetDemo(p.id);
          await refresh();
        } catch (err) {
          showError(container, L.loadError, err);
        }
      }));
    }

    const del = button(L.delete, 'act', async () => {
      await deleteFlow(p, isActive);
    });
    del.style.background = 'var(--red)';
    del.style.color = '#fff';
    line.append(del);
    return line;
  }

  const createLine = el('div', 'profile-create');
  createLine.style.display = 'flex';
  createLine.style.flexWrap = 'wrap';
  createLine.style.gap = '8px';
  createLine.style.marginTop = '12px';
  const nameInput = document.createElement('input');
  nameInput.placeholder = L.profileName;
  createLine.append(nameInput);
  createLine.append(button(L.createProfile, 'act', async () => {
    const name = nameInput.value.trim();
    if (!name) {
      alert(L.needName);
      return;
    }
    try {
      await ctx.profiles.create(name);
      nameInput.value = '';
      await refresh();
    } catch (err) {
      showError(container, L.loadError, err);
    }
  }));
  createLine.append(button(L.createDemo, 'act', async () => {
    try {
      await ctx.profiles.createDemo();
      await refresh();
    } catch (err) {
      showError(container, L.loadError, err);
    }
  }));

  section.append(createLine);
  await refresh();
  container.append(section);
}