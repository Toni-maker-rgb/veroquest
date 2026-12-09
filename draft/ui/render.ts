import { S, getSaveMode, getLastSavedAt } from '../app/app-state.ts';
import { getRoute, href } from '../app/router.ts';
import { getUi } from './ui-state.ts';
import { icon, logo } from './components/primitives.ts';
import { drawerShell, lightboxShell, lockShell } from './components/overlay.ts';
import { renderOnboarding } from './screens/onboarding.ts';
import { renderToday } from './screens/today.ts';
import { renderCategory } from './screens/category.ts';
import { renderAssets } from './screens/assets.ts';
import { renderCalendar, dayDrawerBody, fillPhotos } from './screens/calendar.ts';
import { renderGoals, goalDrawerBody } from './screens/goals.ts';
import { renderInsights } from './screens/insights.ts';
import { renderProfile } from './screens/profile.ts';
import { renderSync, fillBackups } from './screens/sync.ts';
import { renderModal } from './modals/index.ts';
import { paintCharts } from './components/charts.ts';
import { photoUrl } from '../features/photos/photos.ts';
import { refreshInstallButtons } from '../app/pwa.ts';
import { applyTheme } from '../features/profile/profile.ts';
import { esc } from '../security/validation/validation.ts';
import { dayNow, clock, fmtTime, DAY_MS } from '../domain/time.ts';
import { CAMPAIGN } from '../domain/catalog.ts';
import { L, fmt, lang } from './i18n.ts';
import type { ScreenId } from '../domain/types.ts';

const NAV: Array<[ScreenId, string, string]> = [
  ['today', 'Сегодня', 'Today'],
  ['assets', 'Активы', 'Assets'],
  ['calendar', 'Календарь', 'Calendar'],
  ['goals', 'Цели', 'Goals'],
  ['insights', 'Инсайты', 'Insights'],
  ['profile', 'Профиль', 'Profile']
];

function navCounts(): Record<string, number> {
  const s = S();
  const today = dayNow();
  return {
    today: Object.keys(s.active).length,
    goals: s.goals.filter((g) => g.status === 'active' && g.deadline < today).length
  };
}

function layout(main: string): string {
  const s = S();
  const route = getRoute();
  const counts = navCounts();
  const isActive = (k: ScreenId) => route.screen === k || (k === 'today' && route.screen === 'category') || (k === 'profile' && route.screen === 'sync');
  const items = NAV.map(([k, ru, en]) => ({ k, label: lang() === 'en' ? en : ru, on: isActive(k), n: counts[k] || 0 }));

  const side =
    '<aside class="side"><a class="side-brand" href="' + href({ screen: 'today' }) + '">' + logo(30) +
    '<div><div class="word">VEROQUEST</div><div class="tag">HONEST LIFE RPG · v4</div></div></a>' +
    items
      .map(
        (it) =>
          '<a class="nav-btn' + (it.on ? ' active' : '') + '" href="' + href({ screen: it.k }) + '">' + icon(it.k) +
          '<span>' + it.label + '</span>' + (it.n ? '<span class="bnav-badge">' + it.n + '</span>' : '') + '</a>'
      )
      .join('') +
    '<a class="nav-btn' + (route.screen === 'sync' ? ' active' : '') + '" href="' + href({ screen: 'sync' }) + '">' + icon('sync') +
    '<span>' + L('Синхронизация', 'Sync') + '</span></a>' +
    '<div class="side-player"><div class="n">👤 ' + esc(s.name) + '</div><div class="l">' + L('Ур.', 'Lv.') + ' ' + s.level + ' · ' + fmt(s.xp) + ' XP</div>' +
    '<div class="bar" style="height:5px"><div class="bar-fill xp" style="width:' + xpPctLocal() + '%"></div></div></div>' +
    '<button class="cmdk-hint" data-a="cmdk-open">⌘K · ' + L('команды', 'commands') + '</button></aside>';

  const saveMode = getSaveMode();
  const savedAt = getLastSavedAt();
  const top =
    '<header class="topbar"><a class="brand" href="' + href({ screen: 'today' }) + '">' + logo(22) + 'VEROQUEST</a>' +
    '<div class="top-pills"><span class="pill fire">🔥 ' + s.streak.n + '</span>' +
    '<span class="pill coin" id="pill-coin">🪙 ' + fmt(s.coins) + '</span>' +
    '<a class="save-pill' + (saveMode === 'saving' ? ' saving' : saveMode === 'error' ? ' error' : '') + '" id="save-state" href="' + href({ screen: 'sync' }) + '">' +
    (saveMode === 'saving' ? '⏳' : saveMode === 'error' ? '⚠' : '✓ ' + (savedAt ? clock(savedAt, lang()) : '')) + '</a>' +
    '<button class="sound-btn" data-a="sound-toggle" aria-label="' + L('Звук', 'Sound') + '">' + (s.sound ? '🔊' : '🔇') + '</button>' +
    '<button class="sound-btn cmdk-top" data-a="cmdk-open" aria-label="' + L('Команды', 'Commands') + '">⌘</button></div></header>';

  const bottom =
    '<nav class="bottom-nav">' +
    items
      .map(
        (it) =>
          '<a class="bnav-btn' + (it.on ? ' active' : '') + '" href="' + href({ screen: it.k }) + '">' + icon(it.k) +
          '<span>' + it.label + '</span>' + (it.n ? '<span class="bnav-badge">' + it.n + '</span>' : '') + '</a>'
      )
      .join('') +
    '</nav>';

  return '<div class="shell">' + side + '<div class="main-wrap">' + top + '<div class="garland" aria-hidden="true"></div><main class="main">' + main + '</main></div>' + bottom + '</div>';
}

function xpPctLocal(): number {
  const s = S();
  const req = (l: number) => (l <= 1 ? 0 : 60 * (l - 1) * (l - 1) + 40 * (l - 1));
  const a = req(s.level);
  const b = req(s.level + 1);
  return b > a ? Math.min(100, Math.round(((s.xp - a) / (b - a)) * 100)) : 100;
}

function screenHtml(): string {
  const route = getRoute();
  if (route.screen === 'category') return renderCategory(route.cat);
  if (route.screen === 'assets') return renderAssets();
  if (route.screen === 'calendar') return renderCalendar();
  if (route.screen === 'goals') return renderGoals();
  if (route.screen === 'insights') return renderInsights();
  if (route.screen === 'profile') return renderProfile();
  if (route.screen === 'sync') return renderSync();
  return renderToday();
}

function overlayHtml(): string {
  const ui = getUi();
  let html = '';
  if (ui.drawer && !ui.locked) {
    if (ui.drawer.type === 'day') {
      const d = dayDrawerBody(ui.drawer.d);
      html += drawerShell(d.title, d.body);
    } else {
      const g = goalDrawerBody(ui.drawer.id);
      if (g) html += drawerShell(g.title, g.body);
    }
  }
  if (ui.lightbox) html += lightboxShell(photoUrl(ui.lightbox), ui.lightbox.cap || '', ui.lightbox.id);
  if (ui.locked) html += lockShell(logo(44), ui.lockErr);
  return html;
}

let lastKey = '';

export function render(): void {
  const app = document.getElementById('app');
  const overlay = document.getElementById('overlay');
  if (!app || !overlay) return;
  const s = S();
  const ui = getUi();
  applyTheme();

  const ae = document.activeElement as HTMLElement | null;
  const fid = ae && ae.id ? ae.id : '';
  let selStart: number | null = null;
  try {
    selStart = (ae as HTMLInputElement | null)?.selectionStart ?? null;
  } catch {
    selStart = null;
  }
  const drawerBody = overlay.querySelector('.drawer-body');
  const drawerScroll = drawerBody ? drawerBody.scrollTop : 0;
  const scrollY = window.scrollY;
  const route = getRoute();
  const key = route.screen + '|' + route.cat;

  try {
    if (!s.onboarded) {
      app.innerHTML = renderOnboarding();
    } else {
      app.innerHTML = layout('<div id="screen-root">' + screenHtml() + '</div>');
    }
    overlay.innerHTML = overlayHtml();

    const existing = document.getElementById('vq-modal');
    if (existing) existing.remove();
    if (ui.modal && !ui.locked) {
      const tmp = document.createElement('div');
      tmp.innerHTML = renderModal();
      const dlg = tmp.firstElementChild as HTMLDialogElement | null;
      if (dlg) {
        overlay.appendChild(dlg);
        try {
          dlg.showModal();
        } catch {
          dlg.setAttribute('open', '');
        }
        dlg.addEventListener('cancel', (e) => {
          e.preventDefault();
          ui.modal = null;
          render();
        });
        dlg.addEventListener('click', (e) => {
          if (e.target !== dlg) return;
          const r = dlg.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
            ui.modal = null;
            render();
          }
        });
      }
    }

    if (ui.cmdk && !ui.locked) renderCmdk();
    else document.getElementById('cmdk')?.remove();

    requestAnimationFrame(() => {
      paintCharts(route.screen);
      const db2 = overlay.querySelector('.drawer-body');
      if (db2 && drawerScroll) db2.scrollTop = drawerScroll;
      if (key === lastKey && scrollY) window.scrollTo(0, scrollY);
      lastKey = key;
      if (route.screen === 'sync') void fillBackups();
      if (ui.drawer && ui.drawer.type === 'day') void fillPhotos(ui.drawer.d);
      refreshInstallButtons();
      updateTimers();
      updateCampaign();
      if (ui.locked) {
        const li = document.getElementById('unlock-input') as HTMLInputElement | null;
        li?.focus();
      } else if (fid) {
        const el = document.getElementById(fid) as HTMLInputElement | null;
        if (el) {
          el.focus();
          try {
            if (selStart !== null) el.setSelectionRange(selStart, selStart);
          } catch {
            /* not a text field */
          }
        }
      }
    });
  } catch (e) {
    app.innerHTML =
      '<div class="recover"><div style="font-size:40px">🛠</div><div class="ob-title">' + L('Не удалось отрисовать экран', 'Could not render the screen') + '</div>' +
      '<div class="hint">' + esc((e as Error).message) + '</div><button class="btn primary" data-a="hard-reset">' + L('Восстановить приложение', 'Recover the app') + '</button></div>';
  }
}

export function updateTimers(): void {
  const s = S();
  const now = Date.now();
  document.querySelectorAll<HTMLElement>('[data-timer]').forEach((el) => {
    const id = el.dataset.timer || '';
    const c = s.active[id];
    if (!c) return;
    const rem = c.deadline - now;
    el.textContent = fmtTime(rem);
    el.classList.toggle('urgent', rem < 60000);
  });
  document.querySelectorAll<HTMLElement>('[data-bar]').forEach((el) => {
    const id = el.dataset.bar || '';
    const c = s.active[id];
    if (!c) return;
    const rem = c.deadline - now;
    const tot = c.deadline - c.start;
    el.style.width = Math.max(0, Math.min(100, (rem / tot) * 100)) + '%';
    el.classList.toggle('urgent', rem < 60000);
  });
}

export function updateCampaign(): void {
  const el = document.getElementById('camp-cd');
  if (!el) return;
  const left = Math.max(0, CAMPAIGN.end - Date.now());
  el.textContent = left
    ? Math.floor(left / DAY_MS) + L('д ', 'd ') + Math.floor((left % DAY_MS) / 3600000) + L('ч', 'h')
    : L('цена 990 ₽', 'price 990 ₽');
}

export interface Command { t: string; k: string; run: () => void }

let commands: Command[] = [];

export function setCommands(list: Command[]): void {
  commands = list;
}

export function filteredCommands(): Command[] {
  const q = getUi().cmdkQuery.trim().toLowerCase();
  return q ? commands.filter((c) => c.t.toLowerCase().includes(q)) : commands;
}

function renderCmdk(): void {
  const ui = getUi();
  let dlg = document.getElementById('cmdk') as HTMLDialogElement | null;
  const list = filteredCommands();
  if (ui.cmdkIndex >= list.length) ui.cmdkIndex = Math.max(0, list.length - 1);
  const body =
    '<input class="cq" id="cmdk-q" name="command-query" autocomplete="off" placeholder="' + L('Команда или поиск…', 'Command or search…') + '" value="' + esc(ui.cmdkQuery) + '">' +
    '<div class="cl">' +
    (list.length
      ? list
          .map(
            (c, i) =>
              '<button class="ci' + (i === ui.cmdkIndex ? ' sel' : '') + '" data-a="cmdk-run" data-i="' + i + '"><span>' + esc(c.t) + '</span>' +
              (c.k ? '<span class="ck">' + c.k + '</span>' : '') + '</button>'
          )
          .join('')
      : '<div class="cmdk-empty">' + L('Ничего не найдено', 'Nothing found') + '</div>') +
    '</div><div class="ch"><span>↑↓ ' + L('выбор', 'select') + '</span><span>Enter ' + L('запуск', 'run') + '</span><span>Esc ' + L('закрыть', 'close') + '</span></div>';
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'cmdk';
    dlg.innerHTML = body;
    document.getElementById('overlay')?.appendChild(dlg);
    try {
      dlg.showModal();
    } catch {
      dlg.setAttribute('open', '');
    }
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      ui.cmdk = false;
      render();
    });
  } else {
    const q = dlg.querySelector('#cmdk-q') as HTMLInputElement | null;
    const focused = document.activeElement === q;
    const pos = q ? q.selectionStart : null;
    dlg.innerHTML = body;
    if (focused) {
      const nq = dlg.querySelector('#cmdk-q') as HTMLInputElement | null;
      nq?.focus();
      try {
        if (nq && pos !== null) nq.setSelectionRange(pos, pos);
      } catch {
        /* ignore */
      }
    }
  }
  const sel = dlg.querySelector('.ci.sel');
  sel?.scrollIntoView({ block: 'nearest' });
}

export function focusCmdk(): void {
  const q = document.getElementById('cmdk-q') as HTMLInputElement | null;
  q?.focus();
}