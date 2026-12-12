import type { IndexPoint, IndexResult, ProgressEvent } from './types';
import { netEvents } from './events';
import { addDays } from '../../shared/utils/date';
import { localDateInZone } from '../../shared/utils/time';

export const INDEX_ALGORITHM_VERSION = 1;
export const INDEX_START = 1000;
export const INDEX_MIN = 100;
export const INDEX_MAX = 1000000000;
export const INDEX_MISS_FACTOR = 0.94;
const MAX_DAYS = 3660;

export function computeIndex(
  events: ProgressEvent[], startDate: string, today: string, timeZone: string, freezes: string[] = []
): IndexResult {
  const byDay = new Map<string, number>();
  for (const e of netEvents(events)) {
    const d = localDateInZone(e.occurredAt, timeZone);
    byDay.set(d, (byDay.get(d) || 0) + e.points);
  }
  const frozen = new Set(freezes);
  let value = INDEX_START;
  const series: IndexPoint[] = [{ date: startDate, value, delta: 0, kind: 'start' }];
  let d = startDate;
  for (let i = 0; i < MAX_DAYS && d <= today; i++) {
    const net = byDay.get(d) || 0;
    let kind: IndexPoint['kind'];
    let delta = 0;
    if (net > 0) {
      const next = Math.min(INDEX_MAX, value + net);
      delta = next - value; value = next; kind = 'gain';
    } else if (frozen.has(d)) {
      kind = 'freeze';
    } else if (d === today) {
      kind = 'pending';
    } else {
      const next = Math.max(INDEX_MIN, Math.round(value * INDEX_MISS_FACTOR));
      delta = next - value; value = next; kind = 'miss';
    }
    series.push({ date: d, value, delta, kind });
    d = addDays(d, 1);
  }
  return { value, series, algorithmVersion: INDEX_ALGORITHM_VERSION };
}
