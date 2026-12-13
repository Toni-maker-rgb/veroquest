import { getCurrentRoute, navigate, routes } from '../router';

export function renderNavBar(container: HTMLElement): void {
  const current = getCurrentRoute();
  
  container.innerHTML = `
    <nav style="
      display: flex;
      gap: 1rem;
      padding: 1rem;
      background: #1a1a1a;
      border-bottom: 1px solid #333;
    ">
      ${routes
        .map(
          (r) => `
          <button
            data-path="${r.path}"
            style="
              padding: 0.5rem 1rem;
              background: ${r.name === current.name ? '#4a90e2' : '#333'};
              color: white;
              border: none;
              border-radius: 4px;
              cursor: pointer;
              font-size: 14px;
            "
          >
            ${r.title}
          </button>
        `
        )
        .join('')}
    </nav>
  `;

  container.querySelectorAll('button[data-path]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const path = (e.currentTarget as HTMLElement).dataset.path;
      if (path) navigate(path);
    });
  });
}