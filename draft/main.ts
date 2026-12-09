import { bootstrap } from './app/bootstrap.ts';

if (typeof Node !== 'undefined' && !Node.prototype.closest) {
  Node.prototype.closest = function (sel: string): Element | null {
    let n: Node | null = this;
    while (n && n.nodeType !== 1) n = n.parentNode;
    let el = n as Element | null;
    while (el) {
      if (el.matches && el.matches(sel)) return el;
      el = el.parentElement;
    }
    return null;
  };
}

void bootstrap().catch((e) => {
  const app = document.getElementById('app');
  if (app) {
    app.innerHTML =
      '<div class="recover"><div style="font-size:40px">🛠</div><div class="ob-title">Veroquest не смог запуститься</div>' +
      '<div class="hint">' + String((e as Error).message || e) + '</div>' +
      '<button class="btn primary" onclick="localStorage.clear();sessionStorage.clear();location.reload()">Сбросить и перезапустить</button></div>';
  }
  console.error('[VQ] bootstrap failed', e);
});