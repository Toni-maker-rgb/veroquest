import type { CategoryId, Route, ScreenId } from '../domain/types.ts';
import { CATS } from '../domain/catalog.ts';

const SCREENS: ScreenId[] = ['today', 'category', 'assets', 'calendar', 'goals', 'insights', 'profile', 'sync'];
const listeners = new Set<(r: Route) => void>();
let current: Route = { screen: 'today', cat: 'training' };

export function parseHash(hash: string): Route {
  const clean = String(hash || '').replace(/^#\/?/, '');
  const parts = clean.split('/').filter(Boolean);
  const head = (parts[0] || 'today') as ScreenId;
  if (head === 'category') {
    const cat = (parts[1] || 'training') as CategoryId;
    return { screen: 'category', cat: CATS.includes(cat) ? cat : 'training' };
  }
  return { screen: SCREENS.includes(head) ? head : 'today', cat: current.cat };
}

export function getRoute(): Route {
  return current;
}

export function href(r: Partial<Route>): string {
  const screen = r.screen || current.screen;
  if (screen === 'category') return '#/category/' + (r.cat || current.cat);
  return '#/' + screen;
}

export function navigate(screen: ScreenId, cat?: CategoryId): void {
  const next: Route = { screen, cat: cat || current.cat };
  const h = href(next);
  if (location.hash === h) {
    current = next;
    for (const fn of listeners) fn(current);
    return;
  }
  location.hash = h;
}

export function onRoute(fn: (r: Route) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initRouter(): void {
  current = parseHash(location.hash);
  window.addEventListener('hashchange', () => {
    current = parseHash(location.hash);
    for (const fn of listeners) fn(current);
  });
}

export function syncHash(): void {
  const h = href(current);
  if (location.hash !== h) history.replaceState(null, '', h);
}