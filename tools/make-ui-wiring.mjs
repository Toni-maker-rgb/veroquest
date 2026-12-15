import fs from 'node:fs';
import path from 'node:path';

const files = {
'src/features/ui/labels.ts': `export const L = {
  hero: '\\u0413\\u0435\\u0440\\u043E\\u0439',
  tasks: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0438',
  habits: '\\u041F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438',
  add: '\\u0414\\u043E\\u0431\\u0430\\u0432\\u0438\\u0442\\u044C',
  complete: '\\u0412\\u044B\\u043F\\u043E\\u043B\\u043D\\u0438\\u0442\\u044C',
  taskPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u0437\\u0430\\u0434\\u0430\\u0447\\u0438',
  noTasks: '\\u041D\\u0435\\u0442 \\u0437\\u0430\\u0434\\u0430\\u0447',
  noHabits: '\\u041D\\u0435\\u0442 \\u043F\\u0440\\u0438\\u0432\\u044B\\u0447\\u0435\\u043A',
  loadError: '\\u041E\\u0448\\u0438\\u0431\\u043A\\u0430 \\u0437\\u0430\\u0433\\u0440\\u0443\\u0437\\u043A\\u0438',
  active: '\\u0430\\u043A\\u0442\\u0438\\u0432\\u043D\\u044B\\u0445',
  today: '\\u0441\\u0435\\u0433\\u043E\\u0434\\u043D\\u044F'
};
`,

'src/features/ui/dom.ts': `export function el(tag: string, className?: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function clear(node: HTMLElement): void {
  node.textContent = '';
}

export function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

export function badge(label: string, kind: string): HTMLElement {
  return el('span', 'badge ' + kind, label);
}

export function badgeKind(label: string): string {
  if (label === '\\u0432\\u044B\\u043F\\u043E\\u043B\\u043D\\u0435\\u043D\\u043E') return 'done';
  if (label === '\\u043F\\u0440\\u043E\\u0441\\u0440\\u043E\\u0447\\u0435\\u043D\\u043E') return 'overdue';
  if (label === '\\u0441\\u0435\\u0433\\u043E\\u0434\\u043D\\u044F') return 'today';
  return '';
}

export function showError(container: HTMLElement, title: string, err: unknown): void {
  clear(container);
  const box = el('div', 'error');
  box.append(el('h2', undefined, title), el('pre', undefined, String(err)));
  container.append(box);
}
`,

'src/features/ui/ui.css': `:root {
  --bg: #0f1218;
  --surface: #181d26;
  --border: #2a3140;
  --text: #e6e9ef;
  --muted: #8b93a7;
  --accent: #5b8cff;
  --green: #3ecf8e;
  --red: #f0546c;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 16px;
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  line-height: 1.5;
}
#app { max-width: 760px; margin: 0 auto; }
.nav { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
.nav-btn {
  background: var(--surface);
  color: var(--muted);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 6px 14px;
  font-size: 0.85rem;
  cursor: pointer;
}
.nav-btn.active { background: var(--accent); color: #fff; border-color: var(--accent); }
h1 { font-size: 1.3rem; margin: 0 0 4px; }
h2 { font-size: 0.95rem; color: var(--muted); margin: 20px 0 8px; }
.stats { display: flex; flex-wrap: wrap; gap: 14px; font-size: 0.82rem; color: var(--muted); }
.bar-wrap { background: var(--surface); border-radius: 6px; height: 8px; margin: 10px 0 4px; overflow: hidden; }
.bar { background: var(--accent); height: 100%; }
.list { list-style: none; padding: 0; margin: 0; }
.row {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 12px;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.row.done { opacity: 0.55; }
.row.done .row-title { text-decoration: line-through; }
.row-title { flex: 1; min-width: 130px; overflow-wrap: anywhere; }
.badge {
  font-size: 0.7rem;
  padding: 2px 8px;
  border-radius: 10px;
  background: var(--border);
  color: var(--muted);
  white-space: nowrap;
}
.badge.done { background: rgba(62,207,142,0.16); color: var(--green); }
.badge.overdue { background: rgba(240,84,108,0.16); color: var(--red); }
.badge.today { background: rgba(91,140,255,0.16); color: var(--accent); }
button.act {
  background: var(--accent);
  color: #fff;
  border: none;
  border-radius: 6px;
  padding: 6px 12px;
  font-size: 0.8rem;
  cursor: pointer;
}
button.act:disabled { opacity: 0.4; cursor: default; }
.add-row { display: flex; gap: 8px; margin-top: 10px; }
.add-row input {
  flex: 1;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 10px;
  color: var(--text);
  font-size: 0.9rem;
}
.empty { color: var(--muted); font-size: 0.85rem; }
.error { color: var(--red); }
.error pre { white-space: pre-wrap; font-size: 0.8rem; }
`,

'src/app/bootstrap.ts': `import { createDB, type VeroquestDB } from '../infrastructure/database/db';
import { ProfileService } from '../application/profile/profile-service';
import { TaskService } from '../application/task/task-service';
import { HabitService } from '../application/habit/habit-service';
import { L } from '../features/ui/labels';

export interface AppContext {
  db: VeroquestDB;
  profileId: string;
  profiles: ProfileService;
  tasks: TaskService;
  habits: HabitService;
  nowISO: () => string;
  newId: () => string;
}

let ctx: AppContext | null = null;
let counter = 0;

const nowISO = (): string => new Date().toISOString();
const newId = (): string => 'ui-' + Date.now().toString(36) + '-' + (counter++).toString(36);

export async function bootstrap(): Promise<AppContext> {
  if (ctx) return ctx;
  const db = createDB();
  const profiles = new ProfileService({ db, nowISO, newId });
  const tasks = new TaskService({ db, nowISO, newId });
  const habits = new HabitService({ db, nowISO, newId });

  let profileId = await profiles.getActiveProfileId();
  if (!profileId || !(await db.profiles.get(profileId))) {
    const usable = (await profiles.list()).filter((p) => !p.archivedAt);
    if (usable.length > 0) {
      profileId = usable[0].id;
      await profiles.switch(profileId);
    } else {
      profileId = (await profiles.create(L.hero)).id;
    }
  }

  ctx = { db, profileId, profiles, tasks, habits, nowISO, newId };
  return ctx;
}

export function getContext(): AppContext {
  if (!ctx) throw new Error('App is not bootstrapped');
  return ctx;
}
`,

'src/pages/DashboardPage.ts': `import type { AppContext } from '../app/bootstrap';
import { buildDashboard } from '../application/queries/dashboard-query';
import { formatIndexValue, formatLevelBar, formatStreak, habitBadges, taskBadges, truncateTitle } from '../features/dashboard/format';
import { badge, badgeKind, button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderDashboardPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const view = await buildDashboard(ctx.db, ctx.profileId, ctx.nowISO());

    const head = el('div');
    head.append(el('h1', undefined, view.profileName));
    const stats = el('div', 'stats');
    stats.append(
      el('span', undefined, formatLevelBar(view.level)),
      el('span', undefined, formatStreak(view.streak)),
      el('span', undefined, formatIndexValue(view.indexValue)),
      el('span', undefined, view.localDate)
    );
    head.append(stats);

    const barWrap = el('div', 'bar-wrap');
    const bar = el('div', 'bar');
    bar.style.width = Math.min(100, Math.max(0, view.level.progressPercent)) + '%';
    barWrap.append(bar);
    head.append(barWrap);
    container.append(head);

    container.append(el('h2', undefined, L.tasks + ' (' + view.totals.tasksActive + ' ' + L.active + ')'));
    if (view.tasks.length === 0) {
      container.append(el('p', 'empty', L.noTasks));
    } else {
      const list = el('ul', 'list');
      for (const t of view.tasks) {
        const row = el('li', t.doneToday ? 'row done' : 'row');
        row.append(el('span', 'row-title', truncateTitle(t.title)));
        for (const b of taskBadges(t)) row.append(badge(b, badgeKind(b)));
        if (!t.doneToday) {
          row.append(button(L.complete, 'act', () => {
            void ctx.tasks.complete(t.id).then(rerender);
          }));
        }
        list.append(row);
      }
      container.append(list);
    }

    container.append(el('h2', undefined, L.habits + ' (' + view.totals.habitsDoneToday + '/' + view.totals.habitsScheduled + ')'));
    if (view.habits.length === 0) {
      container.append(el('p', 'empty', L.noHabits));
    } else {
      const list = el('ul', 'list');
      for (const h of view.habits) {
        const row = el('li', h.doneToday ? 'row done' : 'row');
        row.append(el('span', 'row-title', truncateTitle(h.title)));
        for (const b of habitBadges(h)) row.append(badge(b, badgeKind(b)));
        list.append(row);
      }
      container.append(list);
    }
  } catch (err) {
    showError(container, L.loadError, err);
  }
}
`,

'src/pages/TasksPage.ts': `import type { AppContext } from '../app/bootstrap';
import { taskBadges, truncateTitle } from '../features/dashboard/format';
import { buildDashboard } from '../application/queries/dashboard-query';
import { badge, badgeKind, button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderTasksPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const view = await buildDashboard(ctx.db, ctx.profileId, ctx.nowISO());
    container.append(el('h1', undefined, L.tasks));

    const addRow = el('div', 'add-row');
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 200;
    input.placeholder = L.taskPlaceholder;

    const submit = (): void => {
      const title = input.value.trim();
      if (!title) return;
      input.value = '';
      void ctx.tasks.create(ctx.profileId, { title, difficulty: 1 }).then(rerender);
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    addRow.append(input, button(L.add, 'act', submit));
    container.append(addRow);

    if (view.tasks.length === 0) {
      container.append(el('p', 'empty', L.noTasks));
      return;
    }

    const list = el('ul', 'list');
    for (const t of view.tasks) {
      const row = el('li', t.doneToday ? 'row done' : 'row');
      row.append(el('span', 'row-title', truncateTitle(t.title)));
      for (const b of taskBadges(t)) row.append(badge(b, badgeKind(b)));
      if (!t.doneToday) {
        row.append(button(L.complete, 'act', () => {
          void ctx.tasks.complete(t.id).then(rerender);
        }));
      }
      list.append(row);
    }
    container.append(list);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}
`,

'src/main.ts': `import './features/ui/ui.css';
import { bootstrap, type AppContext } from './app/bootstrap';
import { getCurrentRoute } from './router';
import { renderNavBar } from './components/NavBar';
import { renderDashboardPage } from './pages/DashboardPage';
import { renderTasksPage } from './pages/TasksPage';
import { clear, el, showError } from './features/ui/dom';
import { L } from './features/ui/labels';

function renderStub(container: HTMLElement, title: string): void {
  clear(container);
  container.append(el('h1', undefined, title), el('p', 'empty', title + ' - wiring in a later package.'));
}

async function renderApp(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;
  clear(app);

  let ctx: AppContext;
  try {
    ctx = await bootstrap();
  } catch (err) {
    showError(app, L.loadError, err);
    return;
  }

  const nav = el('div');
  nav.id = 'navbar';
  const page = el('div');
  page.id = 'page';
  app.append(nav, page);

  renderNavBar(nav);
  const route = getCurrentRoute();
  document.title = 'Veroquest - ' + route.title;

  const rerender = (): void => { void renderApp(); };

  switch (route.name) {
    case 'tasks':
      await renderTasksPage(page, ctx, rerender);
      break;
    case 'calendar':
    case 'habits':
    case 'goals':
      renderStub(page, route.title);
      break;
    default:
      await renderDashboardPage(page, ctx, rerender);
  }
}

window.addEventListener('popstate', () => { void renderApp(); });
void renderApp();
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content, 'utf8');
  console.log('WRITE ' + rel);
}
console.log('VQ-011: UI wiring created (7 files, ASCII-only sources).');