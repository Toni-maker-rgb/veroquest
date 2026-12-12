import type { PeriodTotals, ProgressEvent } from './types';
import { localDateInZone } from '../../shared/utils/time';

export function applyAward(events: ProgressEvent[], ev: ProgressEvent): { events: ProgressEvent[]; accepted: boolean } {
  if (ev.eventType !== 'award') return { events, accepted: false };
  if (!ev.idempotencyKey || !Number.isInteger(ev.points) || ev.points <= 0) return { events, accepted: false };
  if (events.some((e) => e.idempotencyKey === ev.idempotencyKey)) return { events, accepted: false };
  return { events: [...events, ev], accepted: true };
}

export function reverseAward(
  events: ProgressEvent[], originalId: string, reversalId: string, nowISO: string
): { events: ProgressEvent[]; accepted: boolean; reversal?: ProgressEvent } {
  const orig = events.find((e) => e.id === originalId && e.eventType === 'award');
  if (!orig) return { events, accepted: false };
  const key = 'reversal:' + originalId;
  if (events.some((e) => e.idempotencyKey === key)) return { events, accepted: false };
  const rev: ProgressEvent = {
    id: reversalId, profileId: orig.profileId, entityType: orig.entityType, entityId: orig.entityId,
    eventType: 'reversal', points: -orig.points, occurredAt: nowISO,
    idempotencyKey: key, reversalOf: originalId
  };
  return { events: [...events, rev], accepted: true, reversal: rev };
}

export function totalXp(events: ProgressEvent[]): number {
  return events.reduce((a, e) => a + e.points, 0);
}

export function netEvents(events: ProgressEvent[]): ProgressEvent[] {
  const reversed = new Set(events.filter((e) => e.reversalOf).map((e) => e.reversalOf));
  return events.filter((e) => e.eventType === 'award' && !reversed.has(e.id));
}

export function totalsByDay(events: ProgressEvent[], timeZone: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of netEvents(events)) {
    const d = localDateInZone(e.occurredAt, timeZone);
    m.set(d, (m.get(d) || 0) + e.points);
  }
  return m;
}

export function periodTotals(events: ProgressEvent[], from: string, to: string, timeZone: string): PeriodTotals {
  const net = netEvents(events);
  let points = 0, count = 0;
  const days = new Set<string>();
  for (const e of net) {
    const d = localDateInZone(e.occurredAt, timeZone);
    if (d >= from && d <= to) { points += e.points; count++; days.add(d); }
  }
  return { from, to, points, events: count, activeDays: days.size };
}
