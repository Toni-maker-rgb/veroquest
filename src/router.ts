export type RouteName = 'dashboard' | 'calendar' | 'tasks' | 'habits' | 'goals';

export interface Route {
  name: RouteName;
  path: string;
  title: string;
}

export const routes: Route[] = [
  { name: 'dashboard', path: '/', title: 'Главная' },
  { name: 'calendar', path: '/calendar', title: 'Календарь' },
  { name: 'tasks', path: '/tasks', title: 'Задачи' },
  { name: 'habits', path: '/habits', title: 'Привычки' },
  { name: 'goals', path: '/goals', title: 'Цели' }
];

export function getCurrentRoute(): Route {
  const path = window.location.pathname;
  return routes.find((r) => r.path === path) || routes[0];
}

export function navigate(path: string): void {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}