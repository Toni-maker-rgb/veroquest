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
  journal: '\\u0414\\u043D\\u0435\\u0432\\u043D\\u0438\\u043A',
  add: '\\u0414\\u043E\\u0431\\u0430\\u0432\\u0438\\u0442\\u044C',
  save: '\\u0421\\u043E\\u0445\\u0440\\u0430\\u043D\\u0438\\u0442\\u044C',
  edit: '\\u0420\\u0435\\u0434\\u0430\\u043A\\u0442\\u0438\\u0440\\u043E\\u0432\\u0430\\u0442\\u044C',
  archive: '\\u0410\\u0440\\u0445\\u0438\\u0432',
  cancel: '\\u041E\\u0442\\u043C\\u0435\\u043D\\u0430',
  delete: '\\u0423\\u0434\\u0430\\u043B\\u0438\\u0442\\u044C',
  upload: '\\u0417\\u0430\\u0433\\u0440\\u0443\\u0437\\u0438\\u0442\\u044C',
  remove: '\\u0423\\u0431\\u0440\\u0430\\u0442\\u044C',
  search: '\\u041F\\u043E\\u0438\\u0441\\u043A',
  searchPlaceholder: '\\u0422\\u0435\\u043A\\u0441\\u0442 \\u0437\\u0430\\u043F\\u0438\\u0441\\u0438...',
  entryPlaceholder: '\\u0422\\u0435\\u043A\\u0441\\u0442 \\u0437\\u0430\\u043F\\u0438\\u0441\\u0438...',
  titlePlaceholder: '\\u0417\\u0430\\u0433\\u043E\\u043B\\u043E\\u0432\\u043E\\u043A (\\u043D\\u0435\\u043E\\u0431\\u044F\\u0437\\u0430\\u0442\\u0435\\u043B\\u044C\\u043D\\u043E)',
  noEntries: '\\u041D\\u0435\\u0442 \\u0437\\u0430\\u043F\\u0438\\u0441\\u0435\\u0439',
  loadError: '\\u041E\\u0448\\u0438\\u0431\\u043A\\u0430 \\u0437\\u0430\\u0433\\u0440\\u0443\\u0437\\u043A\\u0438',
  uploadError: '\\u041E\\u0448\\u0438\\u0431\\u043A\\u0430 \\u0437\\u0430\\u0433\\u0440\\u0443\\u0437\\u043A\\u0438 \\u0444\\u0430\\u0439\\u043B\\u0430',
  uploadRejected: '\\u0424\\u0430\\u0439\\u043B \\u043E\\u0442\\u043A\\u043B\\u043E\\u043D\\u0451\\u043D',
  emptyRequired: '\\u0422\\u0435\\u043A\\u0441\\u0442 \\u043D\\u0435 \\u0434\\u043E\\u043B\\u0436\\u0435\\u043D \\u0431\\u044B\\u0442\\u044C \\u043F\\u0443\\u0441\\u0442\\u044B\\u043C',
  linkTo: '\\u041F\\u0440\\u0438\\u0432\\u044F\\u0437\\u0430\\u0442\\u044C \\u043A',
  linkedTasks: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0430\\u043C',
  linkedGoals: '\\u0426\\u0435\\u043B\\u044F\\u043C',
  linkedQuests: '\\u041A\\u0432\\u0435\\u0441\\u0442\\u0430\\u043C',
  noFiles: '\\u041D\\u0435\\u0442 \\u0444\\u0430\\u0439\\u043B\\u043E\\u0432',
  archived: '\\u0430\\u0440\\u0445\\u0438\\u0432'
};
`,

'src/features/ui/journal.css': `.journal-form {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px;
  margin-bottom: 16px;
}
.journal-form input[type="text"] {
  width: 100%;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 10px;
  color: var(--text);
  font-size: 0.9rem;
  margin-bottom: 8px;
}
.journal-form textarea {
  width: 100%;
  min-height: 80px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 10px;
  color: var(--text);
  font-size: 0.9rem;
  resize: vertical;
  margin-bottom: 8px;
  font-family: inherit;
}
.journal-form .form-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: 8px;
}
.journal-form .form-row label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.82rem;
  color: var(--muted);
  cursor: pointer;
}
.journal-preview {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.journal-preview .thumb {
  position: relative;
  width: 72px;
  height: 72px;
  border-radius: 6px;
  overflow: hidden;
  background: var(--bg);
  border: 1px solid var(--border);
}
.journal-preview .thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.journal-preview .thumb button {
  position: absolute;
  top: 2px;
  right: 2px;
  background: rgba(0,0,0,0.6);
  color: #fff;
  border: none;
  border-radius: 3px;
  padding: 0 4px;
  font-size: 0.7rem;
  cursor: pointer;
}
.entry {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px;
  margin-bottom: 10px;
}
.entry .entry-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}
.entry .entry-title {
  font-weight: 600;
  font-size: 1rem;
}
.entry .entry-date {
  font-size: 0.78rem;
  color: var(--muted);
}
.entry .entry-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 8px 0;
}
.entry .entry-meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.entry .thumbs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.entry .thumbs img {
  width: 60px;
  height: 60px;
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid var(--border);
}
.entry.archived {
  opacity: 0.6;
}
.entry .link-chip {
  font-size: 0.72rem;
  background: var(--border);
  color: var(--muted);
  border-radius: 10px;
  padding: 2px 8px;
}
`,

'src/pages/JournalPage.ts': `import type { AppContext } from '../app/bootstrap';
import type { JournalEntry, JournalDraft, EntryLink, ImageMime } from '../domain/journal/types';
import type { MediaUploadInput } from '../domain/journal/journal';
import { clear, el, button, showError, badge } from '../features/ui/dom';
import { L } from '../features/ui/labels';
import { escapeHtml } from '../shared/utils/escape';

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const MAX_FILE_BYTES = 8 * 1024 * 1024;

interface FormState {
  editingId: string | null;
  title: string;
  text: string;
  pendingMedia: Array<{ id: string; url: string }>;
  links: EntryLink[];
}

function newFormState(): FormState {
  return { editingId: null, title: '', text: '', pendingMedia: [], links: [] };
}

async function readAsUint8Array(file: File): Promise<Uint8Array> {
  const buf = await file.arrayBuffer();
  return new Uint8Array(buf);
}

function localToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

async function loadEntries(ctx: AppContext, search: string): Promise<JournalEntry[]> {
  if (search.trim()) {
    return ctx.db.journalEntries.where('profileId').equals(ctx.profileId).toArray()
      .then((all) => {
        const q = search.trim().toLowerCase();
        return all
          .filter((e) => !e.archivedAt)
          .filter((e) => e.text.toLowerCase().includes(q) || (e.title ?? '').toLowerCase().includes(q))
          .sort((a, b) => (a.localDate < b.localDate ? 1 : a.localDate > b.localDate ? -1 : 0));
      });
  }
  const all = await ctx.db.journalEntries.where('profileId').equals(ctx.profileId).toArray();
  return all
    .filter((e) => !e.archivedAt)
    .sort((a, b) => (a.localDate < b.localDate ? 1 : a.localDate > b.localDate ? -1 : 0));
}

function renderForm(
  container: HTMLElement, ctx: AppContext, state: FormState, rerender: () => void
): void {
  const form = el('div', 'journal-form');

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.maxLength = 120;
  titleInput.placeholder = L.titlePlaceholder;
  titleInput.value = state.title;
  titleInput.addEventListener('input', () => { state.title = titleInput.value; });

  const textArea = document.createElement('textarea');
  textArea.maxLength = 20000;
  textArea.placeholder = L.entryPlaceholder;
  textArea.value = state.text;
  textArea.addEventListener('input', () => { state.text = textArea.value; });

  const preview = el('div', 'journal-preview');
  const refreshPreview = (): void => {
    preview.textContent = '';
    for (const m of state.pendingMedia) {
      const wrap = el('div', 'thumb');
      const img = document.createElement('img');
      img.src = m.url;
      img.alt = '';
      const rm = button('\\u00D7', '', () => {
        state.pendingMedia = state.pendingMedia.filter((x) => x.id !== m.id);
        refreshPreview();
      });
      wrap.append(img, rm);
      preview.append(wrap);
    }
  };

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = Array.from(ALLOWED_MIME).join(',');
  fileInput.multiple = true;
  fileInput.addEventListener('change', async () => {
    const files = Array.from(fileInput.files ?? []);
    for (const f of files) {
      if (state.pendingMedia.length >= 10) break;
      if (f.size > MAX_FILE_BYTES || !ALLOWED_MIME.has(f.type)) continue;
      try {
        const bytes = await readAsUint8Array(f);
        const input: MediaUploadInput & { fileName?: string } = {
          declaredMime: f.type as ImageMime,
          size: f.size,
          bytes,
          fileName: f.name
        };
        const r = await ctx.media.upload(ctx.profileId, input);
        if (!r.rejected) {
          const url = URL.createObjectURL(f);
          state.pendingMedia.push({ id: r.meta.id, url });
        }
      } catch {
        /* ignore single file failure */
      }
    }
    fileInput.value = '';
    refreshPreview();
  });

  const linkRow = el('div', 'form-row');
  linkRow.append(el('span', undefined, L.linkTo + ': '));

  const addSelect = async (
    label: string, entityType: 'task' | 'goal' | 'quest'
  ): Promise<HTMLElement> => {
    const select = document.createElement('select');
    const opt0 = document.createElement('option');
    opt0.value = '';
    opt0.textContent = label;
    select.append(opt0);
    const items = await ctx.db
      .table(entityType === 'task' ? 'tasks' : entityType === 'goal' ? 'goals' : 'quests')
      .where('profileId').equals(ctx.profileId).toArray();
    for (const it of items) {
      const opt = document.createElement('option');
      opt.value = it.id;
      opt.textContent = (it.title ?? '') + (it.status === 'completed' || it.status === 'done' ? ' \\u2713' : '');
      select.append(opt);
    }
    select.addEventListener('change', () => {
      const id = select.value;
      if (!id) return;
      if (!state.links.some((l) => l.entityType === entityType && l.entityId === id)) {
        state.links.push({ entityType, entityId: id });
      }
      select.value = '';
    });
    return select;
  };

  const actions = el('div', 'form-row');

  const submit = async (): Promise<void> => {
    const text = state.text.trim();
    if (!text) return;
    const today = localToday();
    const draft: JournalDraft = {
      title: state.title.trim() || undefined,
      text,
      localDate: today,
      mediaIds: state.pendingMedia.map((m) => m.id),
      links: state.links.slice()
    };

    if (state.editingId) {
      const existing = await ctx.db.journalEntries.get(state.editingId);
      if (existing) {
        const allMedia = Array.from(new Set([
          ...existing.mediaIds, ...draft.mediaIds ?? []
        ]));
        const allLinks = [...existing.links];
        for (const lnk of draft.links ?? []) {
          if (!allLinks.some((l) => l.entityType === lnk.entityType && l.entityId === lnk.entityId)) {
            allLinks.push(lnk);
          }
        }
        await ctx.db.journalEntries.put({
          ...existing,
          title: draft.title,
          text: draft.text,
          mediaIds: allMedia,
          links: allLinks,
          updatedAt: ctx.nowISO()
        });
      }
    } else {
      await ctx.db.journalEntries.add({
        id: ctx.newId(),
        profileId: ctx.profileId,
        title: draft.title,
        text: draft.text,
        localDate: draft.localDate,
        createdAt: ctx.nowISO(),
        updatedAt: ctx.nowISO(),
        mediaIds: draft.mediaIds ?? [],
        links: draft.links ?? []
      });
    }

    for (const m of state.pendingMedia) URL.revokeObjectURL(m.url);
    Object.assign(state, newFormState());
    rerender();
  };

  const resetBtn = button(L.cancel, 'act', () => {
    for (const m of state.pendingMedia) URL.revokeObjectURL(m.url);
    Object.assign(state, newFormState());
    rerender();
  });
  const saveBtn = button(state.editingId ? L.save : L.add, 'act', () => { void submit(); });

  actions.append(resetBtn, saveBtn);

  Promise.all([
    addSelect(L.linkedTasks, 'task'),
    addSelect(L.linkedGoals, 'goal'),
    addSelect(L.linkedQuests, 'quest')
  ]).then((selects) => {
    for (const s of selects) linkRow.append(s);
  });

  form.append(titleInput, textArea, linkRow, fileInput, preview, actions);
  refreshPreview();
  container.append(form);
}

function renderEntry(
  entry: JournalEntry, ctx: AppContext, state: FormState, rerender: () => void
): HTMLElement {
  const row = el('div', entry.archivedAt ? 'entry archived' : 'entry');

  const head = el('div', 'entry-head');
  const title = el('span', 'entry-title', entry.title ?? '\\u2014');
  const date = el('span', 'entry-date', entry.localDate);
  head.append(title, date);
  row.append(head);

  const textNode = el('div', 'entry-text');
  textNode.textContent = entry.text;
  row.append(textNode);

  if (entry.links.length > 0) {
    const meta = el('div', 'entry-meta');
    for (const l of entry.links) {
      meta.append(el('span', 'link-chip', l.entityType + ':' + l.entityId.slice(0, 8)));
    }
    row.append(meta);
  }

  if (entry.mediaIds.length > 0) {
    const thumbs = el('div', 'thumbs');
    for (const id of entry.mediaIds) {
      ctx.media.get(id).then((m) => {
        if (!m) return;
        const blob = new Blob([m.data], { type: m.mimeType });
        const url = URL.createObjectURL(blob);
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        thumbs.append(img);
      });
    }
    row.append(thumbs);
  }

  const actions = el('div', 'form-row');
  actions.append(button(L.edit, 'act', () => {
    state.editingId = entry.id;
    state.title = entry.title ?? '';
    state.text = entry.text;
    state.links = entry.links.map((l) => ({ ...l }));
    state.pendingMedia = [];
    rerender();
  }));
  actions.append(button(L.archive, 'act', () => {
    void ctx.db.journalEntries.put({ ...entry, archivedAt: ctx.nowISO(), updatedAt: ctx.nowISO() }).then(rerender);
  }));
  row.append(actions);

  return row;
}

export async function renderJournalPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const state = newFormState();
    container.append(el('h1', undefined, L.journal));

    const searchRow = el('div', 'add-row');
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.placeholder = L.searchPlaceholder;
    let timer: number | null = null;
    searchInput.addEventListener('input', () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => { rerender(); }, 250);
    });
    searchRow.append(searchInput);
    container.append(searchRow);

    renderForm(container, ctx, state, rerender);

    const entries = await loadEntries(ctx, searchInput.value);
    if (entries.length === 0) {
      container.append(el('p', 'empty', L.noEntries));
      return;
    }

    const list = el('div');
    for (const e of entries) list.append(renderEntry(e, ctx, state, rerender));
    container.append(list);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}
`,

'src/router.ts': `export type RouteName = 'dashboard' | 'calendar' | 'tasks' | 'habits' | 'goals' | 'quests' | 'journal';

export interface Route { name: RouteName; path: string; title: string }

export const routes: Route[] = [
  { name: 'dashboard', path: '/', title: '\\u0413\\u043B\\u0430\\u0432\\u043D\\u0430\\u044F' },
  { name: 'tasks', path: '/tasks', title: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0438' },
  { name: 'habits', path: '/habits', title: '\\u041F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438' },
  { name: 'goals', path: '/goals', title: '\\u0426\\u0435\\u043B\\u0438' },
  { name: 'quests', path: '/quests', title: '\\u041A\\u0432\\u0435\\u0441\\u0442\\u044B' },
  { name: 'journal', path: '/journal', title: '\\u0414\\u043D\\u0435\\u0432\\u043D\\u0438\\u043A' },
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
import './features/ui/journal.css';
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
      await renderCalendarPage(page, ctx);
      break;
    default:
      await renderDashboardPage(page, ctx, rerender);
  }
}

window.addEventListener('popstate', () => { void renderApp(); });
void renderApp();
`,

'src/app/bootstrap.ts': `import { createDB, type VeroquestDB } from '../infrastructure/database/db';
import { ProfileService } from '../application/profile/profile-service';
import { TaskService } from '../application/task/task-service';
import { HabitService } from '../application/habit/habit-service';
import { GoalService } from '../application/goal/goal-service';
import { QuestService } from '../application/quest/quest-service';
import { MediaService } from '../application/media/media-service';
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

  ctx = { db, profileId, profiles, tasks, habits, goals, quests, media, nowISO, newId };
  return ctx;
}

export function getContext(): AppContext {
  if (!ctx) throw new Error('App is not bootstrapped');
  return ctx;
}
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content, 'utf8');
  console.log('WRITE ' + rel);
}
console.log('JournalPage created (7 files, ASCII-only).');