import { S, commit } from '../../app/app-state.ts';
import { PRICE, MAX_FREEZES } from '../../domain/catalog.ts';
import { dayNow, dateStr } from '../../domain/time.ts';
import { getSeries } from '../../domain/assets/assets.ts';
import { totalTasks } from '../../domain/progression/stats.ts';
import { rankName } from '../../domain/progression/progression.ts';
import { checkAch } from '../../domain/achievements/achievements.ts';
import { isPro, requirePro } from '../../security/licensing/licensing.ts';
import { makeEnvelope } from '../../infrastructure/storage/storage.ts';
import { L, fmt } from '../../ui/i18n.ts';
import { toast, sound } from '../../ui/components/feedback.ts';

export function buy(kind: 'freeze' | 'boost' | 'shield'): void {
  const s = S();
  const price = PRICE[kind];
  if (kind === 'freeze' && s.freezes >= MAX_FREEZES) return void toast(L('Максимум', 'Maximum'), 'error');
  if (s.coins < price) {
    sound('error');
    return void toast(L('Недостаточно монет', 'Not enough coins'), 'error');
  }
  s.coins -= price;
  if (kind === 'freeze') {
    s.freezes++;
    sound('ice');
    toast('🧊 +1', 'ice');
  }
  if (kind === 'boost') {
    s.boostUntil = Math.max(s.boostUntil, Date.now()) + 3600000;
    sound('coin');
    toast('⚡ XP×2 · 1h', 'gold');
  }
  if (kind === 'shield') {
    s.shields++;
    sound('ice');
    toast('🛡 +1', 'ice');
  }
  commit();
  checkAch();
}

export async function exportJson(): Promise<void> {
  const env = await makeEnvelope(S());
  const blob = new Blob([JSON.stringify(env, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'veroquest-backup-' + dateStr(dayNow()) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast(L('Резервная копия сохранена', 'Backup saved'), 'success');
}

export function exportCsv(): void {
  if (!requirePro()) return;
  const s = S();
  const rows: string[][] = [['date', 'tasks', 'xp', 'mood', 'notes', 'photos', 'index']];
  Object.keys(s.days)
    .map(Number)
    .sort((a, b) => a - b)
    .forEach((d) => {
      const x = s.days[String(d)];
      const e = s.asset.series.find((y) => y.d === d);
      rows.push([dateStr(d), String(x.done || 0), String(x.xp || 0), x.mood == null ? '' : String(x.mood), String((x.notes || []).length), String(x.photos || 0), e ? String(e.v) : '']);
    });
  for (const g of s.goals) rows.push(['goal', g.title, g.status, g.progress + '/' + g.target, g.unit, dateStr(g.deadline), '']);
  const csv = rows.map((r) => r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  a.download = 'veroquest-' + dateStr(dayNow()) + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast(L('CSV сохранён', 'CSV saved'), 'success');
}

export function toggleTheme(): void {
  if (!requirePro()) return;
  const s = S();
  s.prefs.theme = s.prefs.theme === 'oled' ? 'default' : 'oled';
  commit();
  sound('tap');
}

export function applyTheme(): void {
  document.body.dataset.theme = S().prefs.theme || 'default';
}

function wrapText(x: CanvasRenderingContext2D, text: string, cx: number, cy: number, mw: number, lh: number, maxLines: number): void {
  const words = String(text).split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (x.measureText(test).width > mw && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = test;
  }
  if (lines.length < maxLines && line) lines.push(line);
  lines.forEach((l, i) => x.fillText(l, cx, cy + i * lh));
}

export async function makeCard(year: boolean): Promise<Blob | null> {
  try {
    const fonts = (document as unknown as { fonts?: { ready: Promise<unknown> } }).fonts;
    if (fonts) await Promise.race([fonts.ready, new Promise((r) => setTimeout(r, 1400))]);
  } catch {
    /* ignore */
  }
  const s = S();
  const SZ = 1080;
  const cv = document.createElement('canvas');
  cv.width = SZ;
  cv.height = SZ;
  const x = cv.getContext('2d');
  if (!x) return null;
  x.fillStyle = '#05060c';
  x.fillRect(0, 0, SZ, SZ);
  const glow = (gx: number, gy: number, r: number, c: string) => {
    const g = x.createRadialGradient(gx, gy, 0, gx, gy, r);
    g.addColorStop(0, c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, SZ, SZ);
  };
  glow(190, 150, 540, year ? 'rgba(255,176,32,.18)' : 'rgba(91,108,255,.22)');
  glow(950, 230, 430, 'rgba(200,85,247,.15)');
  glow(770, 990, 540, 'rgba(45,212,160,.11)');
  x.strokeStyle = year ? 'rgba(255,176,32,.42)' : 'rgba(91,108,255,.38)';
  x.lineWidth = 3;
  x.strokeRect(28, 28, SZ - 56, SZ - 56);

  x.save();
  x.translate(64, 64);
  x.scale(3.4, 3.4);
  const lg = x.createLinearGradient(3, 2, 29, 30);
  lg.addColorStop(0, '#5b6cff');
  lg.addColorStop(0.6, '#c855f7');
  lg.addColorStop(1, '#ffb020');
  x.beginPath();
  x.moveTo(16, 2);
  x.lineTo(29, 12);
  x.lineTo(16, 30);
  x.lineTo(3, 12);
  x.closePath();
  x.globalAlpha = 0.92;
  x.fillStyle = lg;
  x.fill();
  x.globalAlpha = 1;
  x.strokeStyle = '#fff';
  x.lineWidth = 2.2;
  x.lineCap = 'round';
  x.lineJoin = 'round';
  x.beginPath();
  x.moveTo(6, 15);
  x.lineTo(12, 15);
  x.lineTo(14, 10);
  x.lineTo(18, 19);
  x.lineTo(20, 15);
  x.lineTo(26, 15);
  x.stroke();
  x.restore();

  const tg = x.createLinearGradient(210, 0, 860, 0);
  tg.addColorStop(0, '#aeb8ff');
  tg.addColorStop(0.55, '#e6b8ff');
  tg.addColorStop(1, '#ffd88a');
  x.fillStyle = tg;
  x.font = '900 60px Unbounded, sans-serif';
  x.fillText(year ? 'VEROQUEST · YEAR' : 'VEROQUEST', 210, 148);
  x.fillStyle = '#939cc4';
  x.font = '700 25px Manrope, sans-serif';
  x.fillText((year ? L('ГОДОВОЙ ОТЧЁТ · ', 'YEAR REPORT · ') : 'HONEST LIFE RPG · ') + L('Индекс себя', 'Self Index'), 214, 194);
  x.fillStyle = '#eef1ff';
  x.font = '800 42px Manrope, sans-serif';
  x.fillText(s.name + ' · ' + rankName(s.level), 70, 296);
  x.fillStyle = '#626c96';
  x.font = '800 23px Manrope, sans-serif';
  x.fillText(L('ИНДЕКС СЕБЯ', 'SELF INDEX'), 70, 368);

  const val = fmt(s.asset.value);
  let fs = 148;
  x.font = '700 ' + fs + 'px "JetBrains Mono", monospace';
  while (x.measureText(val).width > SZ - 430 && fs > 84) {
    fs -= 8;
    x.font = '700 ' + fs + 'px "JetBrains Mono", monospace';
  }
  x.save();
  x.shadowColor = 'rgba(45,212,160,.45)';
  x.shadowBlur = 42;
  x.fillStyle = '#fff';
  x.fillText(val, 66, 508);
  x.restore();

  x.font = '700 34px Manrope, sans-serif';
  x.fillStyle = '#ffb020';
  x.fillText('🔥 ' + (year ? s.streak.best : s.streak.n), 70, 600);
  x.fillStyle = '#2dd4a0';
  x.fillText('✅ ' + totalTasks(s), 270, 600);
  x.fillStyle = '#c855f7';
  x.fillText('🏁 ' + s.counters.goalsDone, 520, 600);
  x.fillStyle = '#39c6ff';
  x.fillText('⚔️ ' + s.level, 720, 600);

  const bx = 70;
  const by = 655;
  const bw = SZ - 140;
  const bh = 225;
  const ser = getSeries(year ? 365 : 30).map((p) => p.v);
  if (ser.length > 1) {
    const mn = Math.min(...ser);
    const mx = Math.max(...ser);
    const rg = mx - mn || 1;
    const px = (i: number) => bx + (i / (ser.length - 1)) * bw;
    const py = (v: number) => by + bh - 8 - ((v - mn) / rg) * (bh - 24);
    x.beginPath();
    ser.forEach((v, i) => (i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v))));
    x.lineTo(px(ser.length - 1), by + bh);
    x.lineTo(px(0), by + bh);
    x.closePath();
    const fg = x.createLinearGradient(0, by, 0, by + bh);
    fg.addColorStop(0, 'rgba(45,212,160,.3)');
    fg.addColorStop(1, 'rgba(45,212,160,0)');
    x.fillStyle = fg;
    x.fill();
    x.lineWidth = year ? 3 : 5;
    x.lineCap = 'round';
    for (let i = 1; i < ser.length; i++) {
      x.beginPath();
      x.moveTo(px(i - 1), py(ser[i - 1]));
      x.lineTo(px(i), py(ser[i]));
      x.strokeStyle = ser[i] < ser[i - 1] ? '#ff4d6d' : '#2dd4a0';
      x.stroke();
    }
    x.fillStyle = '#626c96';
    x.font = '700 22px Manrope, sans-serif';
    x.fillText((year ? '365 ' : '30 ') + L('дней', 'days'), bx, by - 12);
  }
  x.fillStyle = '#626c96';
  x.font = '500 21px "JetBrains Mono", monospace';
  x.fillText('Veroquest © 2026 · ' + dateStr(dayNow()) + (year ? ' · year report' : ' · sealed report'), 70, 1032);
  x.fillStyle = tg;
  x.font = '800 25px Manrope, sans-serif';
  x.textAlign = 'right';
  x.fillText('#Veroquest', SZ - 70, 1032);
  x.textAlign = 'left';
  return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
}

export async function shareCard(year: boolean): Promise<void> {
  if (year && !isPro()) {
    requirePro();
    return;
  }
  try {
    const blob = await makeCard(year);
    if (!blob) throw new Error('noblob');
    const name = (year ? 'veroquest-year-' : 'veroquest-report-') + dateStr(dayNow()) + '.png';
    const file = new File([blob], name, { type: 'image/png' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare && nav.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Veroquest', text: '⚔️ Veroquest · ' + S().name });
      toast(L('Карточка отправлена', 'Card shared'), 'success');
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      toast(L('Карточка сохранена', 'Card saved'), 'success');
    }
    sound('coin');
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
    toast(L('Не удалось создать карточку', 'Could not create the card'), 'error');
  }
}

export function shareProgress(): void {
  const s = S();
  const txt = '⚔️ Veroquest — ' + s.name + ': ' + L('Ур.', 'Lv.') + ' ' + s.level + ' · ' + L('Индекс себя', 'Self index') + ' ' + fmt(s.asset.value) + ' · 🔥 ' + s.streak.n + ' · ✅ ' + totalTasks(s);
  if (navigator.share) void navigator.share({ title: 'Veroquest', text: txt }).catch(() => copyText(txt));
  else copyText(txt);
}

export function copyText(txt: string): void {
  if (!txt) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => toast('📋 ' + L('Скопировано', 'Copied'), 'success')).catch(() => fallbackCopy(txt));
  } else fallbackCopy(txt);
}

function fallbackCopy(txt: string): void {
  try {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast('📋 ' + L('Скопировано', 'Copied'), 'success');
  } catch {
    toast(txt, 'ice');
  }
}