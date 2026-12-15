export function renderDashboardPage(container: HTMLElement): void {
  container.textContent = '';
  const wrap = document.createElement('div');
  const h = document.createElement('h1');
  h.textContent = 'Главная';
  const p = document.createElement('p');
  p.textContent = 'Дашборд подключается в отдельном пакете.';
  wrap.append(h, p);
  container.append(wrap);
}