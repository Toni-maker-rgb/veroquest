const cache = new Map<string, Intl.DateTimeFormat>();

export function localDateInZone(nowISO: string, timeZone: string): string {
  let fmt = cache.get(timeZone);
  if (!fmt) {
    try {
      fmt = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    } catch {
      throw new Error('Invalid time zone: ' + timeZone);
    }
    cache.set(timeZone, fmt);
  }
  const parts = fmt.formatToParts(new Date(nowISO));
  const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? '';
  return get('year') + '-' + get('month') + '-' + get('day');
}
