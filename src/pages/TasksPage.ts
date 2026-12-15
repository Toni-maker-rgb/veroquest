export function renderTasksPage(container: HTMLElement): void {
  container.textContent = '';
  const h = document.createElement('h1');
  h.textContent = 'Задачи';
  const p = document.createElement('p');
  p.textContent = 'Список задач подключается в отдельном пакете.';
  container.append(h, p);
}