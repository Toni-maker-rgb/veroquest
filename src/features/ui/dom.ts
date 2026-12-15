export function el(tag: string, className?: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function clear(node: HTMLElement): void {
  node.textContent = '';
}

export function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

export function badge(label: string, kind: string): HTMLElement {
  return el('span', 'badge ' + kind, label);
}

export function badgeKind(label: string): string {
  if (label === '\u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043E') return 'done';
  if (label === '\u043F\u0440\u043E\u0441\u0440\u043E\u0447\u0435\u043D\u043E') return 'overdue';
  if (label === '\u0441\u0435\u0433\u043E\u0434\u043D\u044F') return 'today';
  return '';
}

export function showError(container: HTMLElement, title: string, err: unknown): void {
  clear(container);
  const box = el('div', 'error');
  box.append(el('h2', undefined, title), el('pre', undefined, String(err)));
  container.append(box);
}
