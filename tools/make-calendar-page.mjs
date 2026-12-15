import fs from 'node:fs';
import path from 'node:path';

const files = {
'src/features/ui/calendar.css': `.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
  margin-top: 12px;
}
.cal-header {
  font-size: 0.72rem;
  color: var(--muted);
  text-align: center;
  padding: 4px 0;
  font-weight: 600;
}
.cal-cell {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 4px;
  min-height: 48px;
  cursor: pointer;
  transition: border-color 0.15s;
}
.cal-cell:hover { border-color: var(--accent); }
.cal-cell.outside { opacity: 0.35; }
.cal-cell.today { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.cal-cell.selected { background: var(--accent); color: #fff; }
.cal-day { font-size: 0.78rem; font-weight: 600; margin-bottom: 2px; }
.cal-dots { display: flex; flex-wrap: wrap; gap: 2px; }
.cal-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.cal-dot.task { background: var(--green); }
.cal-dot.habit { background: #a78bfa; }
.cal-dot.quest { background: var(--yellow); }
.cal-dot.journal { background: var(--red); }
.cal-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.cal-nav .month-label {
  font-size: 1rem;
  font-weight: 600;
}
.cal-detail {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px;
  margin-top: 16px;
}
.cal-detail h3 {
  font-size: 0.9rem;
  margin: 0 0 8px;
  color: var(--muted);
}
.cal-detail ul {
  list-style: none;
  padding: 0;
  margin: 4px 0;
}
.cal-detail li {
  font-size: 0.85rem;
  padding: 2px 0;
}
.cal-detail .empty {
  color: var(--muted);
  font-size: 0.85rem;
}
`,

'src/pages/CalendarPage.ts': `import type { AppContext } from '../app/bootstrap';
import type { MonthGrid, DaySummary } from '../domain/calendar/types';
import { clear, el, button, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

const MONTH_NAMES = [
  '\\u042F\\u043D\\u0432\\u0430\\u0440\\u044C', '\\u0424\\u0435\\u0432\\u0440\\u0430\\u043B\\u044C', '\\u041C\\u0430\\u0440\\u0442',
  '\\u0410\\u043F\\u0440\\u0435\\u043B\\u044C', '\\u041C\\u0430\\u0439', '\\u0418\\u044E\\u043D\\u044C',
  '\\u0418\\u044E\\u043B\\u044C', '\\u0410\\u0432\\u0433\\u0443\\u0441\\u0442', '\\u0421\\u0435\\u043D\\u0442\\u044F\\u0431\\u0440\\u044C',
  '\\u041E\\u043A\\u0442\\u044F\\u0431\\u0440\\u044C', '\\u041D\\u043E\\u044F\\u0431\\u0440\\u044C', '\\u0414\\u0435\\u043A\\u0430\\u0431\\u0440\\u044C'
];
const WEEKDAYS_SUN = ['\\u0412\\u0441', '\\u041F\\u043D', '\\u0412\\u0442', '\\u0421\\u0440', '\\u0427\\u0442', '\\u041F\\u0442', '\\u0421\\u0431'];
const WEEKDAYS_MON = ['\\u041F\\u043D', '\\u0412\\u0442', '\\u0421\\u0440', '\\u0427\\u0442', '\\u041F\\u0442', '\\u0421\\u0431', '\\u0412\\u0441'];

interface CalendarState {
  year: number;
  month: number;
  selectedDate: string | null;
}

function makeDot(kind: string): HTMLElement {
  const d = el('span', 'cal-dot ' + kind);
  return d;
}

async function renderDetail(
  container: HTMLElement, ctx: AppContext, date: string
): Promise<void> {
  clear(container);
  try {
    const view = await ctx.calendar.getDayView(ctx.profileId, date);
    const box = el('div', 'cal-detail');
    box.append(el('h3', undefined, date));

    if (view.summary.total === 0) {
      box.append(el('p', 'empty', '\\u041D\\u0435\\u0442 \\u0430\\u043A\\u0442\\u0438\\u0432\\u043D\\u043E\\u0441\\u0442\\u0438'));
      container.append(box);
      return;
    }

    if (view.tasks.length > 0) {
      box.append(el('strong', undefined, L.tasks + ': ' + view.tasks.length));
      const ul = document.createElement('ul');
      for (const t of view.tasks) {
        const li = document.createElement('li');
        li.textContent = t.title;
        ul.append(li);
      }
      box.append(ul);
    }

    if (view.habits.length > 0) {
      box.append(el('strong', undefined, L.habits + ': ' + view.habits.length));
      const ul = document.createElement('ul');
      for (const h of view.habits) {
        const li = document.createElement('li');
        li.textContent = h.title;
        ul.append(li);
      }
      box.append(ul);
    }

    if (view.journal.length > 0) {
      box.append(el('strong', undefined, L.journal + ': ' + view.journal.length));
      const ul = document.createElement('ul');
      for (const j of view.journal) {
        const li = document.createElement('li');
        li.textContent = j.text.slice(0, 80);
        ul.append(li);
      }
      box.append(ul);
    }

    container.append(box);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}

async function renderMonth(
  container: HTMLElement, ctx: AppContext, state: CalendarState, detailContainer: HTMLElement
): Promise<void> {
  const gridWrap = container.querySelector('.cal-grid');
  if (gridWrap) gridWrap.remove();

  try {
    const view = await ctx.calendar.getMonthView(ctx.profileId, state.year, state.month);
    const grid = view.grid;
    const days = view.days;
    const weekStartsOn = grid.weekStartsOn;
    const weekdays = weekStartsOn === 1 ? WEEKDAYS_MON : WEEKDAYS_SUN;

    const calGrid = el('div', 'cal-grid');

    for (const wd of weekdays) {
      calGrid.append(el('div', 'cal-header', wd));
    }

    for (const cell of grid.cells) {
      const cellEl = el('div', 'cal-cell');
      if (!cell.isCurrentMonth) cellEl.classList.add('outside');
      if (cell.isToday) cellEl.classList.add('today');
      if (state.selectedDate === cell.localDate) cellEl.classList.add('selected');

      const dayLabel = el('div', 'cal-day', String(cell.day));
      cellEl.append(dayLabel);

      const summary = days.get(cell.localDate);
      if (summary && summary.hasActivity) {
        const dots = el('div', 'cal-dots');
        if (summary.tasks > 0) dots.append(makeDot('task'));
        if (summary.habits > 0) dots.append(makeDot('habit'));
        if (summary.quests > 0) dots.append(makeDot('quest'));
        if (summary.journalEntries > 0) dots.append(makeDot('journal'));
        cellEl.append(dots);
      }

      cellEl.addEventListener('click', () => {
        state.selectedDate = cell.localDate;
        void renderDetail(detailContainer, ctx, cell.localDate);
        void renderMonth(container, ctx, state, detailContainer);
      });

      calGrid.append(cellEl);
    }

    container.append(calGrid);

    const monthLabel = container.querySelector('.month-label');
    if (monthLabel) {
      monthLabel.textContent = MONTH_NAMES[state.month] + ' ' + state.year;
    }
  } catch (err) {
    showError(container, L.loadError, err);
  }
}

export async function renderCalendarPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const now = new Date(ctx.nowISO());
    const state: CalendarState = { year: now.getFullYear(), month: now.getMonth(), selectedDate: null };

    const nav = el('div', 'cal-nav');
    const prevBtn = button('\\u2190', 'act', () => {
      state.month--;
      if (state.month < 0) { state.month = 11; state.year--; }
      state.selectedDate = null;
      void renderMonth(container, ctx, state, detailContainer);
    });
    const nextBtn = button('\\u2192', 'act', () => {
      state.month++;
      if (state.month > 11) { state.month = 0; state.year++; }
      state.selectedDate = null;
      void renderMonth(container, ctx, state, detailContainer);
    });
    const label = el('span', 'month-label', MONTH_NAMES[state.month] + ' ' + state.year);
    nav.append(prevBtn, label, nextBtn);
    container.append(nav);

    const detailContainer = el('div');
    container.append(detailContainer);

    await renderMonth(container, ctx, state, detailContainer);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}
`,

'src/app/bootstrap.ts': `import { createDB, type VeroquestDB } from '../infrastructure/database/db';
import { ProfileService } from '../application/profile/profile-service';
import { TaskService } from '../application/task/task-service';
import { HabitService } from '../application/habit/habit-service';
import { GoalService } from '../application/goal/goal-service';
import { QuestService } from '../application/quest/quest-service';
import { MediaService } from '../application/media/media-service';
import { CalendarService } from '../application/calendar/calendar-service';
import { L } from '../features/ui/labels';

export interface AppContext {
  db: VeroquestDB;
  profileId: string;
  profiles: ProfileService;
  tasks: TaskService;
  habits: HabitService;
  goals: GoalService;
  quests: QuestService;
  media: MediaService;
  calendar: CalendarService;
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
  const media = new MediaService({ db, nowISO, newId });
  const calendar = new CalendarService({ db, nowISO });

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

  ctx = { db, profileId, profiles, tasks, habits, goals, quests, media, calendar, nowISO, newId };
  return ctx;
}

export function getContext(): AppContext {
  if (!ctx) throw new Error('App is not bootstrapped');
  return ctx;
}
`,

'src/main.ts': `import './features/ui/ui.css';
import './features/ui/journal.css';
import './features/ui/calendar.css';
import { bootstrap, type AppContext } from './app/bootstrap';
import { getCurrentRoute } from './router';
import { renderNavBar } from './components/NavBar';
import { renderDashboardPage } from './pages/DashboardPage';
import { renderTasksPage } from './pages/TasksPage';
import { renderHabitsPage } from './pages/HabitsPage';
import { renderGoalsPage } from './pages/GoalsPage';
import { renderCalendarPage } from './pages/CalendarPage';
import { renderQuestsPage } from './pages/QuestsPage';
import { renderJournalPage } from './pages/JournalPage';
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
    case 'journal':
      await renderJournalPage(page, ctx, rerender);
      break;
    case 'calendar':
      await renderCalendarPage(page, ctx, rerender);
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
console.log('CalendarPage created (5 files, ASCII-only).');