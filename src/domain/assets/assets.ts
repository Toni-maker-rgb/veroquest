import { S, commit } from '../../app/app-state.ts';
import { MISS_PCT } from '../catalog.ts';
import { dayNow, dateOf } from '../time.ts';
import { ensureDay } from '../progression/daily.ts';
import type { FeedKind, SeriesPoint } from '../types.ts';
import { L } from '../../ui/i18n.ts';
import { toast, sound } from '../../ui/components/feedback.ts';

function seriesEntry(d: number): SeriesPoint {
  const s = S();
  const arr = s.asset.series;
  let e = arr.find((x) => x.d === d);
  if (!e) {
    e = { d, v: s.asset.value };
    arr.push(e);
    arr.sort((a, b) => a.d - b.d);
    if (arr.length > 760) arr.splice(0, arr.length - 760);
  }
  return e;
}

function feedPush(kind: FeedKind, label: string, points: number, pct: number, d: number): void {
  const s = S();
  const ts = d === dayNow() ? Date.now() : dateOf(d).getTime() + 43200000;
  s.asset.feed.unshift({ ts, d, kind, label, points, pct });
  if (s.asset.feed.length > 80) s.asset.feed.length = 80;
}

export function assetAdd(points: number, label: string, kind: FeedKind = 'up', d: number = dayNow()): void {
  const s = S();
  s.asset.started = true;
  s.asset.value = Math.round(s.asset.value + points);
  if (s.asset.value > s.asset.peak) s.asset.peak = s.asset.value;
  seriesEntry(d).v = s.asset.value;
  feedPush(kind, label, points, 0, d);
}

export function assetDrop(pct: number, label: string, kind: FeedKind = 'crash', d: number = dayNow()): void {
  const s = S();
  const loss = Math.max(1, Math.round((s.asset.value * pct) / 100));
  s.asset.value = Math.max(100, s.asset.value - loss);
  s.asset.crashedEver = true;
  seriesEntry(d).v = s.asset.value;
  feedPush(kind, label, 0, pct, d);
}

export function getSeries(range: number): Array<{ d: number; v: number; crash: boolean }> {
  const s = S();
  const today = dayNow();
  const map: Record<number, number> = {};
  for (const e of s.asset.series) map[e.d] = e.v;
  const out: Array<{ d: number; v: number; crash: boolean }> = [];
  let prev = 1000;
  for (let d = today - range + 1; d <= today; d++) {
    const v = map[d] !== undefined ? map[d] : d === today ? s.asset.value : prev;
    const rec = s.days[String(d)];
    out.push({ d, v, crash: !!(rec && rec.crash) });
    prev = v;
  }
  return out;
}

export function prevClose(): number {
  const s = S();
  const today = dayNow();
  const before = s.asset.series.filter((e) => e.d < today);
  return before.length ? before[before.length - 1].v : 1000;
}

export function deltaToday(): number {
  const p = prevClose();
  return p ? ((S().asset.value - p) / p) * 100 : 0;
}

export function drawdown(): number {
  const a = S().asset;
  return a.peak > 0 ? ((a.value - a.peak) / a.peak) * 100 : 0;
}

export function processDays(): void {
  const s = S();
  const today = dayNow();
  let crashes = 0;
  const startVal = s.asset.value;
  for (let d = s.asset.lastProcessed + 1; d < today; d++) {
    if (d < s.created || !s.asset.started) continue;
    const rec = s.days[String(d)];
    if (rec && rec.done > 0) continue;
    ensureDay(d).crash = true;
    crashes++;
    assetDrop(MISS_PCT, '', 'crash', d);
  }
  s.asset.lastProcessed = today - 1;
  if (crashes > 0) {
    const lost = startVal - s.asset.value;
    commit();
    sound('crash');
    setTimeout(
      () =>
        toast(
          L('📉 Пропущено дней', '📉 Missed days') + ': ' + crashes + ' · −' + lost + ' (' + Math.round((lost / startVal) * 100) + '%)',
          'error'
        ),
      700
    );
  }
}