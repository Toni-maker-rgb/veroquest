import { getCurrentRoute } from './router';
import { renderNavBar } from './components/NavBar';
import { renderDashboardPage } from './pages/DashboardPage';
import { renderCalendarPage } from './pages/CalendarPage';
import { renderTasksPage } from './pages/TasksPage';

function renderApp(): void {
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    <div id="navbar"></div>
    <div id="page"></div>
  `;

  const navbarContainer = document.getElementById('navbar')!;
  const pageContainer = document.getElementById('page')!;

  renderNavBar(navbarContainer);

  const route = getCurrentRoute();
  switch (route.name) {
    case 'dashboard':
      renderDashboardPage(pageContainer);
      break;
    case 'calendar':
      renderCalendarPage(pageContainer);
      break;
    case 'tasks':
      renderTasksPage(pageContainer);
      break;
    default:
      renderDashboardPage(pageContainer);
  }
}

window.addEventListener('popstate', renderApp);
renderApp();