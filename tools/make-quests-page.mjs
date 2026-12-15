import fs from 'node:fs';
import path from 'node:path';

const files = {
'src/features/ui/labels.ts': `export const L = {
  hero: '\\u0413\\u0435\\u0440\\u043E\\u0439',
  tasks: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0438',
  habits: '\\u041F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438',
  goals: '\\u0426\\u0435\\u043B\\u0438',
  calendar: '\\u041A\\u0430\\u043B\\u0435\\u043D\\u0434\\u0430\\u0440\\u044C',
  quests: '\\u041A\\u0432\\u0435\\u0441\\u0442\\u044B',
  add: '\\u0414\\u043E\\u0431\\u0430\\u0432\\u0438\\u0442\\u044C',
  complete: '\\u0412\\u044B\\u043F\\u043E\\u043B\\u043D\\u0438\\u0442\\u044C',
  undo: '\\u041E\\u0442\\u043C\\u0435\\u043D\\u0438\\u0442\\u044C',
  start: '\\u041D\\u0430\\u0447\\u0430\\u0442\\u044C',
  cancelQuest: '\\u041E\\u0442\\u043C\\u0435\\u043D\\u0438\\u0442\\u044C',
  plus: '+',
  minus: '\\u2212',
  taskPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u0437\\u0430\\u0434\\u0430\\u0447\\u0438',
  habitPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u043F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438',
  goalPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u0446\\u0435\\u043B\\u0438',
  noTasks: '\\u041D\\u0435\\u0442 \\u0437\\u0430\\u0434\\u0430\\u0447',
  noHabits: '\\u041D\\u0435\\u0442 \\u043F\\u0440\\u0438\\u0432\\u044B\\u0447\\u0435\\u043A',
  noGoals: '\\u041D\\u0435\\u0442 \\u0446\\u0435\\u043B\\u0435\\u0439',
  noQuests: '\\u041D\\u0435\\u0442 \\u043A\\u0432\\u0435\\u0441\\u0442\\u043E\\u0432',
  loadError: '\\u041E\\u0448\\u0438\\u0431\\u043A\\u0430 \\u0437\\u0430\\u0433\\u0440\\u0443\\u0437\\u043A\\u0438',
  active: '\\u0430\\u043A\\u0442\\u0438\\u0432\\u043D\\u044B\\u0445',
  streak: '\\u0441\\u0435\\u0440\\u0438\\u044F',
  overdue: '\\u043F\\u0440\\u043E\\u0441\\u0440\\u043E\\u0447\\u0435\\u043D\\u043E',
  fromTemplate: '\\u0418\\u0437 \\u0448\\u0430\\u0431\\u043B\\u043E\\u043D\\u0430',
  available: '\\u0414\\u043E\\u0441\\u0442\\u0443\\u043F\\u043D\\u044B\\u0435',
  activeTitle: '\\u0410\\u043A\\u0442\\u0438\\u0432\\u043D\\u044B\\u0435',
  historyTitle: '\\u0418\\u0441\\u0442\\u043E\\u0440\\u0438\\u044F',
  stepDone: '\\u0448\\u0430\\u0433'
};
`,

'src/app/bootstrap.ts': `import { createDB, type VeroquestDB } from '../infrastructure/database/db';
import { ProfileService } from '../application/profile/profile-service';
import { TaskService } from '../application/task/task-service';
import { HabitService } from '../application/habit/habit-service';
import { GoalService } from '../application/goal/goal-service';
import { QuestService } from '../application/quest/quest-service';
import { L } from '../features/ui/labels';

export interface AppContext {
  db: VeroquestDB;
  profileId: string;
  profiles: ProfileService;
  tasks: TaskService;
  habits: HabitService;
  goals: GoalService;
  quests: QuestService;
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
  const quests = new QuestService({ db, nowISO, newId });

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

  ctx = { db, profileId, profiles, tasks, habits, goals, quests, nowISO, newId };
  return ctx;
}

export function getContext(): AppContext {
  if (!ctx) throw new Error('App is not bootstrapped');
  return ctx;
}
`,

'src/pages/QuestsPage.ts': `import type { AppContext } from '../app/bootstrap';
import { QUEST_TEMPLATES } from '../domain/quest/quest';
import { button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderQuestsPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const quests = await ctx.quests.list(ctx.profileId);
    container.append(el('h1', undefined, L.quests));

    container.append(el('h2', undefined, L.fromTemplate));
    const tplRow = el('div', 'add-row');
    for (const t of QUEST_TEMPLATES) {
      tplRow.append(button(t.title, 'act', () => {
        void ctx.quests.createFromTemplate(ctx.profileId, t.id).then(rerender);
      }));
    }
    container.append(tplRow);

    const available = quests.filter((q) => q.status === 'available');
    const active = quests.filter((q) => q.status === 'active');
    const done = quests.filter((q) => q.status === 'completed' || q.status === 'failed');

    if (available.length > 0) {
      container.append(el('h2', undefined, L.available));
      const list = el('ul', 'list');
      for (const q of available) {
        const row = el('li', 'row');
        row.append(el('span', 'row-title', q.title));
        row.append(el('span', 'badge', '+' + q.rewardXp + ' XP'));
        row.append(button(L.start, 'act', () => { void ctx.quests.start(q.id).then(rerender); }));
        list.append(row);
      }
      container.append(list);
    }

    if (active.length > 0) {
      container.append(el('h2', undefined, L.activeTitle));
      const list = el('ul', 'list');
      for (const q of active) {
        const row = el('li', 'row');
        const main = el('div');
        main.style.flex = '1';
        main.style.minWidth = '200px';
        main.append(el('div', 'row-title', q.title));
        for (const s of q.steps) {
          const stepRow = el('div', 'stats');
          stepRow.append(el('span', undefined, (s.completedAt ? '[x] ' : '[ ] ') + s.title));
          if (!s.completedAt) {
            stepRow.append(button('+', 'act', () => { void ctx.quests.completeStep(q.id, s.id).then(rerender); }));
          } else {
            stepRow.append(button(L.minus, 'act', () => { void ctx.quests.undoStep(q.id, s.id).then(rerender); }));
          }
          main.append(stepRow);
        }
        row.append(main);

        const allDone = q.steps.every((s) => !!s.completedAt);
        if (allDone) {
          row.append(button(L.complete, 'act', () => { void ctx.quests.complete(q.id).then(rerender); }));
        }
        row.append(button(L.cancelQuest, 'act', () => { void ctx.quests.cancel(q.id).then(rerender); }));
        list.append(row);
      }
      container.append(list);
    }

    if (done.length > 0) {
      container.append(el('h2', undefined, L.historyTitle));
      const list = el('ul', 'list');
      for (const q of done) {
        const row = el('li', 'row done');
        row.append(el('span', 'row-title', q.title));
        row.append(el('span', 'badge', q.status === 'completed' ? '+' + q.rewardXp + ' XP' : L.cancelQuest));
        list.append(row);
      }
      container.append(list);
    }

    if (available.length === 0 && active.length === 0 && done.length === 0) {
      container.append(el('p', 'empty', L.noQuests));
    }
  } catch (err) {
    showError(container, L.loadError, err);
  }
}
`,

'src/router.ts': `export type RouteName = 'dashboard' | 'calendar' | 'tasks' | 'habits' | 'goals' | 'quests';

export interface Route { name: RouteName; path: string; title: string }

export const routes: Route[] = [
  { name: 'dashboard', path: '/', title: '\\u0413\\u043B\\u0430\\u0432\\u043D\\u0430\\u044F' },
  { name: 'tasks', path: '/tasks', title: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0438' },
  { name: 'habits', path: '/habits', title: '\\u041F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438' },
  { name: 'goals', path: '/goals', title: '\\u0426\\u0435\\u043B\\u0438' },
  { name: 'quests', path: '/quests', title: '\\u041A\\u0432\\u0435\\u0441\\u0442\\u044B' },
  { name: 'calendar', path: '/calendar', title: '\\u041A\\u0430\\u043B\\u0435\\u043D\\u0434\\u0430\\u0440\\u044C' }
];

export function getCurrentRoute(): Route {
  const path = window.location.pathname;
  return routes.find((r) => r.path === path) || routes[0];
}

export function navigate(path: string): void {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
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
import { renderQuestsPage } from './pages/QuestsPage';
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
    case 'quests':
      await renderQuestsPage(page, ctx, rerender);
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
console.log('VQ-013: QuestsPage created, QuestService wired into bootstrap.');