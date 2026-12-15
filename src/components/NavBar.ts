import { getCurrentRoute, navigate, routes } from '../router';

export function renderNavBar(container: HTMLElement): void {
  container.textContent = '';
  const current = getCurrentRoute();
  const nav = document.createElement('nav');
  nav.className = 'nav';

  for (const r of routes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = r.title;
    btn.dataset.path = r.path;
    btn.className = r.name === current.name ? 'nav-btn active' : 'nav-btn';
    btn.addEventListener('click', () => navigate(r.path));
    nav.append(btn);
  }

  container.append(nav);
}