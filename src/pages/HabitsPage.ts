export function renderHabitsPage(container: HTMLElement): void {
  container.textContent = '';
  const h = document.createElement('h1');
  h.textContent = 'Привычки';
  const p = document.createElement('p');
  p.textContent = 'Список привычек подключается в отдельном пакете.';
  container.append(h, p);
}