import { L } from '../ui/i18n.ts';
import { toast } from '../ui/components/feedback.ts';
import { flushSync, S } from './app-state.ts';
import { getUi } from '../ui/ui-state.ts';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BIPEvent | null = null;
let reloadTimer: ReturnType<typeof setTimeout> | null = null;

export function canInstall(): boolean {
  return !!deferred;
}

export function isStandalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

export function refreshInstallButtons(): void {
  const show = canInstall() && !isStandalone();
  document.querySelectorAll<HTMLElement>('[data-install]').forEach((el) => {
    el.hidden = !show;
  });
  document.querySelectorAll<HTMLElement>('[data-installed-chip]').forEach((el) => {
    el.hidden = !isStandalone();
  });
}

export async function installPWA(): Promise<void> {
  if (!deferred) {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    toast(
      ios
        ? L('iPhone: «Поделиться» → «На экран „Домой“»', 'iPhone: Share → Add to Home Screen')
        : L('Меню браузера → «Установить приложение»', 'Browser menu → Install app'),
      'ice'
    );
    return;
  }
  await deferred.prompt();
  try {
    await deferred.userChoice;
  } catch {
    /* ignore */
  }
  deferred = null;
  refreshInstallButtons();
}

function safeToReload(): boolean {
  const ui = getUi();
  if (ui.modal || ui.drawer || ui.locked || ui.lightbox) return false;
  const s = S();
  return !(s.pomo && s.pomo.running);
}

function scheduleReload(): void {
  if (reloadTimer) return;
  toast(L('🚀 Новая версия — обновляюсь', '🚀 New version — updating'), 'gold');
  const attempt = () => {
    if (document.hidden || safeToReload()) {
      flushSync();
      location.reload();
      return;
    }
    reloadTimer = setTimeout(() => {
      reloadTimer = null;
      attempt();
    }, 45000);
  };
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    attempt();
  }, 4000);
}

export function initPwa(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BIPEvent;
    refreshInstallButtons();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    refreshInstallButtons();
    toast(L('🎉 Приложение установлено!', '🎉 App installed!'), 'success');
  });
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'SW_UPDATED') scheduleReload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('sw.js')
      .then((reg) => {
        setInterval(() => {
          try {
            void reg.update();
          } catch {
            /* ignore */
          }
        }, 900000);
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) {
            try {
              void reg.update();
            } catch {
              /* ignore */
            }
          }
        });
      })
      .catch(() => {
        /* offline-first still works from cache */
      });
  });
}