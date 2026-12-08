import { S } from '../../app/app-state.ts';
import { dayNow, monthMatrix, dayFromYMD } from '../../domain/time.ts';

export interface MonthStats { done: number; notes: number; crash: number; photos: number }

export function monthStats(offset: number): MonthStats {
  const s = S();
  const { y, m, days } = monthMatrix(offset);
  const out: MonthStats = { done: 0, notes: 0, crash: 0, photos: 0 };
  for (let dd = 1; dd <= days; dd++) {
    const rec = s.days[String(dayFromYMD(y, m, dd))];
    if (!rec) continue;
    out.done += rec.done;
    out.notes += (rec.notes || []).length;
    out.photos += rec.photos || 0;
    if (rec.crash) out.crash++;
  }
  return out;
}

export function searchNotes(query: string, limit = 8): Array<{ d: number; text: string }> {
  const s = S();
  const q = query.trim().toLowerCase();
  const res: Array<{ d: number; text: string }> = [];
  if (!q) return res;
  const keys = Object.keys(s.days).map(Number).sort((a, b) => b - a);
  for (const d of keys) {
    for (const n of s.days[String(d)].notes || []) {
      if (n.text.toLowerCase().includes(q)) {
        res.push({ d, text: n.text });
        if (res.length >= limit) return res;
      }
    }
  }
  return res;
}

export function upcomingDeadlines(days = 7): Array<{ id: string; title: string; deadline: number }> {
  const today = dayNow();
  return S()
    .goals.filter((g) => g.status === 'active' && g.deadline >= today && g.deadline <= today + days)
    .sort((a, b) => a.deadline - b.deadline)
    .map((g) => ({ id: g.id, title: g.title, deadline: g.deadline }));
}