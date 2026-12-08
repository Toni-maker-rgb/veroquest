import { S } from '../../app/app-state.ts';
import { MOODS, MONTHS_NOM, WD } from '../../domain/catalog.ts';
import { dayNow, monthMatrix, dayFromYMD, dateStr, clock } from '../../domain/time.ts';
import { esc } from '../../security/validation/validation.ts';
import { getUi } from '../ui-state.ts';
import { L, lang } from '../i18n.ts';
import { ensureDay } from '../../domain/progression/daily.ts';
import { showUndo, sound } from '../components/feedback.ts';
import { commit } from '../../app/app-state.ts';
import { uid } from '../../security/validation/validation.ts';
import { checkAch } from '../../domain/achievements/achievements.ts';
import { toast } from '../components/feedback.ts';
import { photoList, photoUrl } from '../../features/photos/photos.ts';

export function renderCalendar(): string {
  const s = S();
  const ui = getUi();
  const today = dayNow();
  const { y, m, first, days, lead } = monthMatrix(ui.monthOffset);
  let done = 0;
  let notes = 0;
  let crash = 0;
  const goalDue: Record<number, boolean> = {};
  for (const g of s.goals) if (g.status === 'active') goalDue[g.deadline] = true;

  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<div class="cal-cell blank"></div>';
  for (let dd = 1; dd <= days; dd++) {
    const d = dayFromYMD(y, m, dd);
    const rec = s.days[String(d)];
    const dn = rec ? rec.done : 0;
    const hasN = !!(rec && rec.notes && rec.notes.length);
    const isCr = !!(rec && rec.crash);
    done += dn;
    if (hasN) notes += rec.notes.length;
    if (isCr) crash++;
    const heat = dn > 0 ? 'background:rgba(45,212,160,' + Math.min(0.55, 0.12 + dn * 0.11) + ');border-color:rgba(45,212,160,' + Math.min(0.7, 0.3 + dn * 0.1) + ')' : '';
    let cls = 'cal-cell';
    if (d === today) cls += ' today';
    if (d > today) cls += ' future';
    if (isCr) cls += ' crash';
    const icons = (isCr ? '<span>📉</span>' : '') + (hasN ? '<span>✎</span>' : '') + (goalDue[d] ? '<span>🎯</span>' : '') + (rec && rec.photos ? '<span>📷</span>' : '');
    cells +=
      '<button class="' + cls + '" style="' + heat + '" data-a="open-day" data-d="' + d + '" aria-label="' + dd + '">' +
      '<span class="cell-num">' + dd + '</span>' +
      (rec && rec.mood !== null && rec.mood !== undefined ? '<span class="cell-mood">' + MOODS[rec.mood] + '</span>' : '') +
      '<span class="cell-icons">' + icons + '</span></button>';
  }

  const head =
    '<div class="cal-head"><button class="btn icon" data-a="cal-prev" aria-label="' + L('Предыдущий месяц', 'Previous month') + '">←</button>' +
    '<div class="cal-title">' + MONTHS_NOM[lang()][m] + ' ' + y + '</div>' +
    '<button class="btn small ghost" data-a="cal-today">' + L('Сегодня', 'Today') + '</button>' +
    '<button class="btn icon" data-a="cal-next" aria-label="' + L('Следующий месяц', 'Next month') + '">→</button></div>';

  const grid =
    '<div class="card"><div class="cal-grid">' + WD[lang()].map((w) => '<div class="cal-wd">' + w + '</div>').join('') + cells + '</div>' +
    '<div class="cal-legend"><span><span class="sw" style="background:rgba(45,212,160,.4)"></span>' + L('активность', 'activity') + '</span>' +
    '<span>📉 ' + L('пропуск', 'missed') + '</span><span>✎ ' + L('заметка', 'note') + '</span><span>🎯 ' + L('дедлайн', 'deadline') + '</span><span>📷 ' + L('фото', 'photo') + '</span></div></div>';

  const stats =
    '<div class="cal-stats"><span class="pill" style="color:var(--grn)">✅ ' + done + '</span>' +
    '<span class="pill" style="color:var(--cyn)">✎ ' + notes + '</span>' +
    '<span class="pill" style="color:var(--red)">📉 ' + crash + '</span></div>';

  const q = ui.noteQuery.trim().toLowerCase();
  let search = '';
  if (q) {
    const res: Array<{ d: number; text: string }> = [];
    Object.keys(s.days)
      .map(Number)
      .sort((a, b) => b - a)
      .forEach((d) => {
        for (const n of s.days[String(d)].notes || []) {
          if (n.text.toLowerCase().includes(q) && res.length < 8) res.push({ d, text: n.text });
        }
      });
    search =
      '<div class="feed">' +
      (res.length
        ? res.map((r) => '<button class="ns-result" data-a="open-day" data-d="' + r.d + '"><span class="d">' + dateStr(r.d) + '</span><span class="s">' + esc(r.text) + '</span><span>→</span></button>').join('')
        : '<div class="muted" style="font-size:12px;text-align:center;padding:8px">' + L('Ничего не найдено', 'Nothing found') + '</div>') +
      '</div>';
  }

  const searchBox =
    '<div class="card" style="display:flex;flex-direction:column;gap:9px">' +
    '<input class="g-search" id="note-q" name="note-search" type="search" placeholder="' + L('Поиск по заметкам…', 'Search notes…') + '" value="' + esc(ui.noteQuery) + '">' +
    search + '</div>';

  return '<div class="screen"><div class="back-row"><div class="title">📅 ' + L('Календарь', 'Calendar') + '</div></div>' + head + grid + stats + searchBox + '</div>';
}

export function dayDrawerBody(d: number): { title: string; body: string } {
  const s = S();
  const ui = getUi();
  const today = dayNow();
  const rec = s.days[String(d)];
  const dn = rec ? rec.done : 0;
  const dxp = rec ? rec.xp : 0;
  const entry = s.asset.series.find((e) => e.d === d);
  const prevE = s.asset.series.filter((e) => e.d < d);
  const pv = prevE.length ? prevE[prevE.length - 1].v : null;
  const delta = entry && pv !== null ? entry.v - pv : entry ? entry.v - 1000 : null;
  const x = new Date(d * 86400000);
  const wdFull = lang() === 'en'
    ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    : ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
  const title = wdFull[(x.getUTCDay() + 6) % 7] + ', ' + dateStr(d);

  const stats =
    '<div class="day-stats"><div class="day-stat"><div class="l">' + L('заданий', 'tasks') + '</div><div class="v" style="color:var(--grn)">' + dn + '</div></div>' +
    '<div class="day-stat"><div class="l">XP</div><div class="v" style="color:var(--amb)">' + dxp + '</div></div>' +
    '<div class="day-stat"><div class="l">Δ ' + L('индекса', 'index') + '</div><div class="v ' + (delta === null ? '' : delta >= 0 ? 'up' : 'down') + '">' +
    (delta === null ? '—' : (delta >= 0 ? '+' : '') + delta) + '</div></div></div>';

  const mood =
    '<div><div class="set-label">' + L('Настроение дня', 'Mood of the day') + '</div><div class="mood-row">' +
    MOODS.map((mm, i) => '<button class="mood-btn' + (rec && rec.mood === i ? ' active' : '') + '" data-a="mood" data-d="' + d + '" data-v="' + i + '" aria-label="' + (i + 1) + '">' + mm + '</button>').join('') +
    '</div></div>';

  const photos =
    '<div><div class="set-label">📷 ' + L('Фотоотчёты', 'Photo reports') + '</div>' +
    '<div id="photo-box" class="photo-box"><div class="muted" style="font-size:12px">…</div></div>' +
    '<div class="note-form" style="margin-top:8px">' +
    '<input class="g-search" id="photo-cap" name="photo-caption" maxlength="60" value="' + esc(ui.photoCap) + '" placeholder="' + L('Подпись (необязательно)', 'Caption (optional)') + '">' +
    '<button class="btn ghost full" style="margin-top:8px" data-a="photo-trigger">📷 ' + L('＋ Добавить фото', '＋ Add photo') + '</button>' +
    '<input type="file" id="photo-file" name="photo-file" accept="image/*" multiple hidden>' +
    '<div class="hint" style="margin-top:6px">' +
    L(
      'Фото хранятся только на этом устройстве. Они не отправляются в сеть и не попадают в коды синхронизации. При сжатии удаляются метаданные, включая геотеги.',
      'Photos live only on this device. They never leave it and are not in sync codes. Compression strips metadata incl. geotags.'
    ) +
    '</div></div></div>';

  const notes = (rec && rec.notes ? rec.notes : [])
    .map((n) => {
      if (ui.editNote === n.id) {
        return (
          '<div class="note note-form"><textarea id="note-edit-text" name="note-edit">' + esc(n.text) + '</textarea>' +
          '<div class="modal-actions"><button class="btn primary small" data-a="note-save-edit" data-d="' + d + '" data-id="' + n.id + '">' + L('Сохранить', 'Save') + '</button>' +
          '<button class="btn ghost small" data-a="note-cancel-edit">' + L('Отмена', 'Cancel') + '</button></div></div>'
        );
      }
      return (
        '<div class="note"><div class="note-text">' + esc(n.text) + '</div><div class="note-meta"><span>' + clock(n.ts, lang()) + '</span>' +
        '<div class="note-actions"><button data-a="note-edit" data-id="' + n.id + '" aria-label="' + L('Изменить', 'Edit') + '">✎</button>' +
        '<button data-a="note-del" data-d="' + d + '" data-id="' + n.id + '" aria-label="' + L('Удалить', 'Delete') + '">🗑</button></div></div></div>'
      );
    })
    .join('');

  const noteBlock =
    '<div><div class="set-label">' + L('Заметки', 'Notes') + '</div><div style="display:flex;flex-direction:column;gap:8px">' +
    (notes || '<div class="muted" style="font-size:12px">' + L('Заметок пока нет', 'No notes yet') + '</div>') +
    '<div class="note-form"><textarea id="note-text" name="note-text" placeholder="' + L('Что произошло в этот день?', 'What happened this day?') + '">' + esc(ui.noteDraft) + '</textarea>' +
    '<button class="btn primary full" style="margin-top:8px" data-a="note-add" data-d="' + d + '">' + L('＋ Добавить заметку', '＋ Add note') + '</button></div></div></div>';

  const log = (rec && rec.log ? rec.log : [])
    .map((l) => '<div class="log-row"><span>' + (l.c ? '✅' : '•') + '</span><span style="flex:1;min-width:0">' + esc(l.n) + '</span><span class="x">+' + l.x + ' XP</span></div>')
    .join('');
  const logBlock = log ? '<div><div class="set-label">' + L('Выполнено в этот день', 'Completed this day') + '</div><div style="display:flex;flex-direction:column;gap:6px">' + log + '</div></div>' : '';

  const hint =
    d > today
      ? '<div class="mirror"><span class="m-ico">🗓</span><span class="m-txt">' + L('Этот день ещё не наступил — можно оставить план.', 'This day has not come yet — leave a plan.') + '</span></div>'
      : !dn && !log
        ? '<div class="mirror"><span class="m-ico">' + (rec && rec.crash ? '📉' : '🌫') + '</span><span class="m-txt">' +
          (rec && rec.crash ? L('Пропущенный день', 'Missed day') + ' · −6%' : L('В этот день не было активности', 'No activity this day')) + '</span></div>'
        : '';

  return { title, body: hint + stats + mood + photos + noteBlock + logBlock };
}

export async function fillPhotos(d: number): Promise<void> {
  const box = document.getElementById('photo-box');
  if (!box) return;
  const rows = await photoList(dateStr(d));
  const again = document.getElementById('photo-box');
  if (!again) return;
  again.innerHTML = rows.length
    ? '<div class="photo-grid">' +
      rows
        .map(
          (r) =>
            '<div class="photo-cell"><button class="photo-open" data-a="photo-open" data-id="' + r.id + '" aria-label="' + esc(r.cap || 'photo') + '">' +
            '<img src="' + photoUrl(r) + '" alt=""></button>' +
            '<button class="p-del" data-a="photo-del" data-id="' + r.id + '" aria-label="' + L('Удалить', 'Delete') + '">🗑</button>' +
            (r.cap ? '<span class="p-cap">' + esc(r.cap) + '</span>' : '') + '</div>'
        )
        .join('') +
      '</div>'
    : '<div class="muted" style="font-size:12px">' + L('Фото пока нет — добавь первый отчёт', 'No photos yet — add your first report') + '</div>';
}

export function addNote(d: number): void {
  const el = document.getElementById('note-text') as HTMLTextAreaElement | null;
  const txt = el ? el.value.trim() : '';
  if (!txt) return;
  ensureDay(d).notes.unshift({ id: uid(), text: txt, ts: Date.now() });
  getUi().noteDraft = '';
  commit();
  sound('tap');
  toast(L('Заметка сохранена', 'Note saved'), 'success');
  checkAch();
}

export function saveNoteEdit(d: number, id: string): void {
  const el = document.getElementById('note-edit-text') as HTMLTextAreaElement | null;
  if (!el) return;
  const txt = el.value.trim();
  if (!txt) return;
  const n = ensureDay(d).notes.find((x) => x.id === id);
  if (n) {
    n.text = txt;
    n.ts = Date.now();
  }
  getUi().editNote = null;
  commit();
  toast(L('Заметка сохранена', 'Note saved'), 'success');
}

export function deleteNote(d: number, id: string): void {
  const day = ensureDay(d);
  const i = day.notes.findIndex((x) => x.id === id);
  if (i < 0) return;
  const removed = day.notes.splice(i, 1)[0];
  S().deleted[removed.id] = Date.now();
  commit();
  sound('tap');
  showUndo(L('Заметка удалена', 'Note deleted'), () => {
    const cur = ensureDay(d);
    cur.notes.splice(Math.min(i, cur.notes.length), 0, removed);
    delete S().deleted[removed.id];
    commit();
  });
}

export function setMood(d: number, v: number): void {
  const rec = ensureDay(d);
  rec.mood = rec.mood === v ? null : v;
  commit();
  sound('tap');
}