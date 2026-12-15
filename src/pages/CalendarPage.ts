export function renderCalendarPage(container: HTMLElement): void {
  container.textContent = '';
  const h = document.createElement('h1');
  h.textContent = 'Календарь';
  const p = document.createElement('p');
  p.textContent = 'Сетка месяца подключается в отдельном пакете.';
  container.append(h, p);
}