import { esc } from '../../security/validation/validation.ts';
import { L } from '../i18n.ts';

export function drawerShell(title: string, body: string): string {
  return (
    '<div class="overlay" data-a="backdrop-drawer"><div class="drawer" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
    '<div class="drawer-head"><div class="drawer-title">' + title + '</div>' +
    '<button class="btn icon ghost" data-a="close-drawer" aria-label="' + L('Закрыть', 'Close') + '">✕</button></div>' +
    '<div class="drawer-body">' + body + '</div></div></div>'
  );
}

export function modalShell(inner: string): string {
  return '<dialog class="modal" id="vq-modal" aria-modal="true">' + inner + '</dialog>';
}

export function lightboxShell(src: string, caption: string, id: string): string {
  return (
    '<div class="lightbox" data-a="lb-close" role="dialog" aria-modal="true">' +
    '<img src="' + src + '" alt="' + esc(caption) + '">' +
    '<div class="lb-bar"><span class="muted" style="font-size:12px">' + esc(caption) + '</span>' +
    '<button class="btn ghost small" data-a="photo-del" data-id="' + id + '">🗑 ' + L('Удалить', 'Delete') + '</button>' +
    '<button class="btn primary small" data-a="lb-close">✕ ' + L('Закрыть', 'Close') + '</button></div></div>'
  );
}

export function lockShell(brand: string, err: boolean): string {
  return (
    '<div class="lock-overlay"><div class="lock-card' + (err ? ' err' : '') + '">' + brand +
    '<div class="lock-title">🔐 ' + L('Приложение защищено', 'App is protected') + '</div>' +
    '<div class="hint">' + L('Введи PIN, чтобы продолжить', 'Enter your PIN to continue') + '</div>' +
    '<input class="lock-input" id="unlock-input" name="pin-unlock" type="password" inputmode="numeric" maxlength="8" placeholder="••••" autocomplete="off" aria-label="PIN">' +
    (err ? '<div class="form-err">' + L('Неверный PIN', 'Wrong PIN') + '</div>' : '') +
    '<button class="btn primary full" data-a="unlock">' + L('Разблокировать', 'Unlock') + '</button>' +
    '<button class="ob-back" data-a="unlock-reset">' + L('Забыл PIN — сбросить всё', 'Forgot PIN — reset everything') + '</button>' +
    '</div></div>'
  );
}