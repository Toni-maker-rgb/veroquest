import { APP_CONFIG } from './app/config';

const root = document.getElementById('app');
if (root) {
  root.textContent = 'Veroquest ' + APP_CONFIG.version + ' · skeleton VQ-002 · schema v' + APP_CONFIG.schema;
}