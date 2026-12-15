export function renderGoalsPage(container: HTMLElement): void {
  container.textContent = '';
  const h = document.createElement('h1');
  h.textContent = 'Цели';
  const p = document.createElement('p');
  p.textContent = 'Список целей подключается в отдельном пакете.';
  container.append(h, p);
}