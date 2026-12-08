export const DAY_MS = 86400000;

export function dayNow(): number {
  return Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / DAY_MS);
}

export function dayOfTs(ts: number): number {
  return Math.floor((ts - new Date(ts).getTimezoneOffset() * 60000) / DAY_MS);
}

export function dateOf(d: number): Date {
  return new Date(d * DAY_MS);
}

export function dayFromYMD(y: number, m: number, dd: number): number {
  return Date.UTC(y, m, dd) / DAY_MS;
}

export function dateStr(d: number): string {
  const x = dateOf(d);
  return x.getUTCFullYear() + '-' + String(x.getUTCMonth() + 1).padStart(2, '0') + '-' + String(x.getUTCDate()).padStart(2, '0');
}

export function parseDate(s: string): number | null {
  const p = String(s).split('-').map(Number);
  if (p.length !== 3 || p.some((n) => isNaN(n))) return null;
  return dayFromYMD(p[0], p[1] - 1, p[2]);
}

export function wdIndex(d: number): number {
  return (dateOf(d).getUTCDay() + 6) % 7;
}

export function monthMatrix(offset: number): { y: number; m: number; first: number; days: number; lead: number } {
  const base = dateOf(dayNow());
  const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + offset, 1));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const first = dayFromYMD(y, m, 1);
  return { y, m, first, days: new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), lead: wdIndex(first) };
}

export function fmtTime(ms: number): string {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (h >= 24) return Math.floor(h / 24) + 'd ' + (h % 24) + 'h ' + String(m).padStart(2, '0') + 'm';
  if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
  return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}

export function clock(ts: number, lang: string): string {
  return new Date(ts).toLocaleTimeString(lang === 'en' ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function dtFull(ts: number, lang: string): string {
  return new Date(ts).toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}