import { getCurrentRoute } from './router';
import { renderNavBar } from './components/NavBar';
import { renderDashboardPage } from './pages/DashboardPage';
import { renderCalendarPage } from './pages/CalendarPage';
import { renderTasksPage } from './pages/TasksPage';

function renderStub(container: HTMLElement, title: string): void {
  container.textContent = '';
  const h = document.createElement('h1');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = title + ' — data wiring comes in a later package.';
  container.append(h, p);
}

function renderApp(): void {
  const app = document.getElementById('app');
  if (!app) return;

  app.textContent = '';

  const navbarContainer = document.createElement('div');
  navbarContainer.id = 'navbar';
  const pageContainer = document.createElement('div');
  pageContainer.id = 'page';
  app.append(navbarContainer, pageContainer);

  renderNavBar(navbarContainer);

  const route = getCurrentRoute();
  document.title = 'Veroquest · ' + route.title;

  switch (route.name) {
    case 'calendar':
      renderCalendarPage(pageContainer);
      break;
    case 'tasks':
      renderTasksPage(pageContainer);
      break;
    case 'habits':
    case 'goals':
      renderStub(pageContainer, route.title);
      break;
    default:
      renderDashboardPage(pageContainer);
  }
}

window.addEventListener('popstate', renderApp);
renderApp();