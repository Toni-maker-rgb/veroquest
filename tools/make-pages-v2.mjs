import fs from 'node:fs';
import path from 'node:path';

const files = {
'src/features/ui/labels.ts': `export const L = {
  hero: '\\u0413\\u0435\\u0440\\u043E\\u0439',
  tasks: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0438',
  habits: '\\u041F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438',
  goals: '\\u0426\\u0435\\u043B\\u0438',
  calendar: '\\u041A\\u0430\\u043B\\u0435\\u043D\\u0434\\u0430\\u0440\\u044C',
  add: '\\u0414\\u043E\\u0431\\u0430\\u0432\\u0438\\u0442\\u044C',
  complete: '\\u0412\\u044B\\u043F\\u043E\\u043B\\u043D\\u0438\\u0442\\u044C',
  undo: '\\u041E\\u0442\\u043C\\u0435\\u043D\\u0438\\u0442\\u044C',
  plus: '+',
  minus: '\\u2212',
  taskPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u0437\\u0430\\u0434\\u0430\\u0447\\u0438',
  habitPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u043F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438',
  goalPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u0446\\u0435\\u043B\\u0438',
  noTasks: '\\u041D\\u0435\\u0442 \\u0437\\u0430\\u0434\\u0430\\u0447',
  noHabits: '\\u041D\\u0435\\u0442 \\u043F\\u0440\\u0438\\u0432\\u044B\\u0447\\u0435\\u043A',
  noGoals: '\\u041D\\u0435\\u0442 \\u0446\\u0435\\u043B\\u0435\\u0439',
  loadError: '\\u041E\\u0448\\u0438\\u0431\\u043A\\u0430 \\u0437\\u0430\\u0433\\u0440\\u0443\\u0437\\u043A\\u0438',
  active: '\\u0430\\u043A\\u0442\\u0438\\u0432\\u043D\\u044B\\u0445',
  streak: '\\u0441\\u0435\\u0440\\u0438\\u044F',
  overdue: '\\u043F\\u0440\\u043E\\u0441\\u0440\\u043E\\u0447\\u0435\\u043D\\u043E'
};
`,

'src/app/bootstrap.ts': `import { createDB, type VeroquestDB } from '../infrastructure/database/db';
import { ProfileService } from '../application/profile/profile-service';
import { TaskService } from '../application/task/task-service';
import { HabitService } from '../application/habit/habit-service';
import { GoalService } from '../application/goal/goal-service';
import { L } from '../features/ui/labels';

export interface AppContext {
  db: VeroquestDB;
  profileId: string;
  profiles: ProfileService;
  tasks: TaskService;
  habits: HabitService;
  goals: GoalService;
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
  const goals = new GoalService({ db, nowISO, newId });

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

  ctx = { db, profileId, profiles, tasks, habits, goals, nowISO, newId };
  return ctx;
}

export function getContext(): AppContext {
  if (!ctx) throw new Error('App is not bootstrapped');
  return ctx;
}
`,

'src/pages/HabitsPage.ts': `import type { AppContext } from '../app/bootstrap';
import { habitStreak, isScheduledOn } from '../domain/habit/habit';
import { localDateInZone } from '../shared/utils/time';
import { button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderHabitsPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const habits = await ctx.habits.list(ctx.profileId);
    const logs = await ctx.db.habitLogs.where('profileId').equals(ctx.profileId).toArray();
    const today = localDateInZone(ctx.nowISO(), 'UTC');

    container.append(el('h1', undefined, L.habits));

    const addRow = el('div', 'add-row');
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 120;
    input.placeholder = L.habitPlaceholder;

    const submit = (): void => {
      const title = input.value.trim();
      if (!title) return;
      input.value = '';
      void ctx.habits.create(ctx.profileId, { title, frequency: { kind: 'daily' } }).then(rerender);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    addRow.append(input, button(L.add, 'act', submit));
    container.append(addRow);

    const visible = habits.filter((h) => !h.archivedAt);
    if (visible.length === 0) {
      container.append(el('p', 'empty', L.noHabits));
      return;
    }

    const list = el('ul', 'list');
    for (const h of visible) {
      const scheduled = isScheduledOn(h.frequency, today);
      const st = habitStreak(logs, h, today);
      const doneCount = logs.filter((l) => l.habitId === h.id && l.localDate === today && l.status === 'completed').length;
      const doneToday = doneCount >= h.targetPerDay;

      const row = el('li', doneToday ? 'row done' : 'row');
      row.append(el('span', 'row-title', h.title));
      row.append(el('span', 'badge today', L.streak + ' ' + st.current));
      if (h.targetPerDay > 1) row.append(el('span', 'badge', doneCount + '/' + h.targetPerDay));

      if (scheduled && !doneToday) {
        row.append(button(L.complete, 'act', () => { void ctx.habits.complete(h.id, today).then(rerender); }));
      }
      if (doneCount > 0) {
        row.append(button(L.undo, 'act', () => { void ctx.habits.undo(h.id, today).then(rerender); }));
      }
      list.append(row);
    }
    container.append(list);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}
`,

'src/pages/GoalsPage.ts': `import type { AppContext } from '../app/bootstrap';
import { isGoalOverdue } from '../domain/goal/goal';
import { button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

const DAY_MS = 86400000;

export async function renderGoalsPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const goals = await ctx.db.goals.where('profileId').equals(ctx.profileId).toArray();
    const today = Math.floor(Date.parse(ctx.nowISO()) / DAY_MS);

    container.append(el('h1', undefined, L.goals));

    const addRow = el('div', 'add-row');
    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.maxLength = 120;
    titleInput.placeholder = L.goalPlaceholder;

    const targetInput = document.createElement('input');
    targetInput.type = 'number';
    targetInput.min = '1';
    targetInput.value = '10';
    targetInput.style.width = '70px';

    const submit = (): void => {
      const title = titleInput.value.trim();
      const target = parseInt(targetInput.value, 10);
      if (!title || !Number.isFinite(target) || target < 1) return;
      titleInput.value = '';
      void ctx.goals.create(ctx.profileId, {
        title, target, unit: '', cat: 'life', deadline: today + 30, linked: false
      }).then(rerender);
    };
    titleInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    addRow.append(titleInput, targetInput, button(L.add, 'act', submit));
    container.append(addRow);

    const active = goals.filter((g) => g.status === 'active');
    if (active.length === 0) {
      container.append(el('p', 'empty', L.noGoals));
      return;
    }

    const list = el('ul', 'list');
    for (const g of active) {
      const overdue = isGoalOverdue(g, today);
      const pct = Math.round((g.progress / g.target) * 100);
      const row = el('li', 'row');

      const main = el('div');
      main.style.flex = '1';
      main.style.minWidth = '200px';
      main.append(el('div', 'row-title', g.title));
      main.append(el('div', 'stats', g.progress + '/' + g.target + ' ' + g.unit + ' (' + pct + '%)'));

      const barWrap = el('div', 'bar-wrap');
      const bar = el('div', 'bar');
      bar.style.width = Math.min(100, Math.max(0, pct)) + '%';
      barWrap.append(bar);
      main.append(barWrap);
      row.append(main);

      if (overdue) row.append(el('span', 'badge overdue', L.overdue));

      row.append(button(L.minus, 'act', () => { void ctx.goals.addProgress(g.id, -1).then(rerender); }));
      row.append(button(L.plus, 'act', () => { void ctx.goals.addProgress(g.id, 1).then(rerender); }));
      list.append(row);
    }
    container.append(list);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}
`,

'src/pages/CalendarPage.ts': `import type { AppContext } from '../app/bootstrap';
import { buildDashboard } from '../application/queries/dashboard-query';
import { clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderCalendarPage(container: HTMLElement, ctx: AppContext): Promise<void> {
  clear(container);
  try {
    const view = await buildDashboard(ctx.db, ctx.profileId, ctx.nowISO());
    container.append(el('h1', undefined, L.calendar));
    container.append(el('p', 'empty', view.localDate));
    const stats = el('div', 'stats');
    stats.append(
      el('span', undefined, L.tasks + ': ' + view.totals.tasksDoneToday + '/' + view.totals.tasksActive),
      el('span', undefined, L.habits + ': ' + view.totals.habitsDoneToday + '/' + view.totals.habitsScheduled)
    );
    container.append(stats);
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
import { renderHabitsPage } from './pages/HabitsPage';
import { renderGoalsPage } from './pages/GoalsPage';
import { renderCalendarPage } from './pages/CalendarPage';
import { clear, el, showError } from './features/ui/dom';
import { L } from './features/ui/labels';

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
    case 'habits':
      await renderHabitsPage(page, ctx, rerender);
      break;
    case 'goals':
      await renderGoalsPage(page, ctx, rerender);
      break;
    case 'calendar':
      await renderCalendarPage(page, ctx);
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
console.log('VQ-012 fixed: 6 files regenerated with GoalService wired and DAY import removed.');