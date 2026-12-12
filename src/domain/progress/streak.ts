import type { ActivityStreak, ProgressEvent } from './types';
import { netEvents } from './events';
import { addDays, dayDiff } from '../../shared/utils/date';
import { localDateInZone } from '../../shared/utils/time';

export const STREAK_ALGORITHM_VERSION = 1;
const MAX_LOOKBACK = 3660;

export function activityStreak(
  events: ProgressEvent[], today: string, timeZone: string, freezes: string[] = []
): ActivityStreak {
  const active = new Set(netEvents(events).map((e) => localDateInZone(e.occurredAt, timeZone)));
  const frozen = new Set(freezes);
  let d = today;
  if (!active.has(d) && !frozen.has(d)) d = addDays(d, -1);
  let current = 0;
  for (let i = 0; i < MAX_LOOKBACK; i++) {
    if (active.has(d)) current++;
    else if (!frozen.has(d)) break;
    d = addDays(d, -1);
  }
  const days = [...new Set([...active, ...frozen])].sort();
  let run = 0, best = 0, prev = '';
  for (const day of days) {
    if (prev === '' || dayDiff(prev, day) !== 1) run = 0;
    if (active.has(day)) { run++; if (run > best) best = run; }
    prev = day;
  }
  return { current, best: Math.max(best, current) };
}
