export function renderDashboardPage(container: HTMLElement): void {
  container.innerHTML = `
    <div style="padding: 2rem;">
      <h1>Главная</h1>
      <p>Здесь будет Dashboard с XP, уровнем, активностью.</p>
    </div>
  `;
}