export type RouteName = 'dashboard' | 'calendar' | 'tasks' | 'habits' | 'goals' | 'quests' | 'journal' | 'settings';

export interface Route { name: RouteName; path: string; title: string }

export const routes: Route[] = [
  { name: 'dashboard', path: '/', title: '\u0413\u043B\u0430\u0432\u043D\u0430\u044F' },
  { name: 'tasks', path: '/tasks', title: '\u0417\u0430\u0434\u0430\u0447\u0438' },
  { name: 'habits', path: '/habits', title: '\u041F\u0440\u0438\u0432\u044B\u0447\u043A\u0438' },
  { name: 'goals', path: '/goals', title: '\u0426\u0435\u043B\u0438' },
  { name: 'quests', path: '/quests', title: '\u041A\u0432\u0435\u0441\u0442\u044B' },
  { name: 'journal', path: '/journal', title: '\u0414\u043D\u0435\u0432\u043D\u0438\u043A' },
  { name: 'calendar', path: '/calendar', title: '\u041A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044C' },
  { name: 'settings', path: '/settings', title: '\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438' }
];

export function getCurrentRoute(): Route {
  const path = window.location.pathname;
  return routes.find((r) => r.path === path) || routes[0];
}

export function navigate(path: string): void {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
