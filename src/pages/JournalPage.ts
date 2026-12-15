import type { AppContext } from '../app/bootstrap';
import type { JournalEntry, JournalDraft, EntryLink, ImageMime, MediaUploadInput } from '../domain/journal/types';
import { clear, el, button, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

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
  const all = await ctx.db.journalEntries.where('profileId').equals(ctx.profileId).toArray();
  const q = search.trim().toLowerCase();
  if (q) {
    return all
      .filter((e) => !e.archivedAt)
      .filter((e) => e.text.toLowerCase().includes(q) || (e.title ?? '').toLowerCase().includes(q))
      .sort((a, b) => (a.localDate < b.localDate ? 1 : a.localDate > b.localDate ? -1 : 0));
  }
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
      const rm = button('\u00D7', '', () => {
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
  fileInput.addEventListener('change', () => {
    void (async () => {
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
    })();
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
    const table = entityType === 'task' ? 'tasks' : entityType === 'goal' ? 'goals' : 'quests';
    const items = await ctx.db.table(table).where('profileId').equals(ctx.profileId).toArray();
    for (const it of items) {
      const opt = document.createElement('option');
      opt.value = it.id;
      opt.textContent = String(it.title ?? '');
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

    if (state.editingId) {
      const existing = await ctx.db.journalEntries.get(state.editingId);
      if (existing) {
        const allMedia = Array.from(new Set([...existing.mediaIds, ...state.pendingMedia.map((m) => m.id)]));
        const allLinks = [...existing.links];
        for (const lnk of state.links) {
          if (!allLinks.some((l) => l.entityType === lnk.entityType && l.entityId === lnk.entityId)) {
            allLinks.push(lnk);
          }
        }
        await ctx.db.journalEntries.put({
          ...existing,
          title: text ? (state.title.trim() || undefined) : existing.title,
          text,
          mediaIds: allMedia,
          links: allLinks,
          updatedAt: ctx.nowISO()
        });
      }
    } else {
      await ctx.db.journalEntries.add({
        id: ctx.newId(),
        profileId: ctx.profileId,
        title: state.title.trim() || undefined,
        text,
        localDate: today,
        createdAt: ctx.nowISO(),
        updatedAt: ctx.nowISO(),
        mediaIds: state.pendingMedia.map((m) => m.id),
        links: state.links.slice()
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

  void Promise.all([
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
  head.append(el('span', 'entry-title', entry.title ?? '\u2014'));
  head.append(el('span', 'entry-date', entry.localDate));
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
      void ctx.media.get(id).then((m) => {
        if (!m) return;
        const copy = new Uint8Array(m.data);
        const blob = new Blob([copy], { type: m.mimeType });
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
