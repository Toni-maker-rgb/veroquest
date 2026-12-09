import { S } from '../../app/app-state.ts';
import { APP_VERSION, SCHEMA } from '../../domain/catalog.ts';
import { storageKb } from '../../domain/progression/stats.ts';
import { getLock } from '../../security/pin-lock/pin-lock.ts';
import { esc } from '../../security/validation/validation.ts';
import { badge, kv, sectionTitle } from '../components/primitives.ts';
import { getUi } from '../ui-state.ts';
import { getSaveMode, getLastSavedAt, getLastAlg } from '../../app/app-state.ts';
import { clock, dtFull, dateStr, dayNow } from '../../domain/time.ts';
import { backupAll } from '../../infrastructure/backup/backup.ts';
import { L, lang } from '../i18n.ts';
import { href } from '../../app/router.ts';

function fmtDate(d: number): string {
  const x = new Date(d * 86400000);
  const gen = lang() === 'en'
    ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    : ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  return x.getUTCDate() + ' ' + gen[x.getUTCMonth()] + ' ' + x.getUTCFullYear();
}

export function renderSync(): string {
  const s = S();
  const ui = getUi();
  const lock = getLock();
  const mode = getSaveMode();
  const savedAt = getLastSavedAt();

  const head =
    '<div class="back-row"><a class="btn icon" href="' + href({ screen: 'profile' }) + '" aria-label="' + L('Назад', 'Back') + '">←</a>' +
    '<div class="title">☁️ ' + L('Аккаунт и синхронизация', 'Account & sync') + '</div><span class="ver-pill">v' + APP_VERSION + '</span></div>';

  const acc =
    '<div class="card"><div class="acc-row"><div class="avatar">' + esc((s.name || 'V').slice(0, 1)) + '</div>' +
    '<div style="flex:1;min-width:150px"><div class="acc-name">' + esc(s.name) +
    ' <button class="btn ghost small" data-a="name-open" aria-label="' + L('Изменить имя', 'Change name') + '">✎</button></div>' +
    '<div class="hint">' + L('Один аккаунт — все твои устройства', 'One account — all your devices') + '</div></div></div>' +
    '<div style="margin-top:10px">' +
    kv(L('Аккаунт создан', 'Created'), fmtDate(s.created)) +
    kv(L('Устройств', 'Devices'), String(Object.keys(s.meta.devices).length)) +
    kv(L('Последняя синхронизация', 'Last sync'), s.meta.lastSync ? dtFull(s.meta.lastSync, lang()) : L('никогда', 'never')) +
    kv(L('Объём данных', 'Data size'), storageKb(s) + ' KB') +
    '</div></div>';

  const auto =
    '<div class="card set-group"><div class="set-label">💾 ' + L('Автосохранение', 'Autosave') + ' ' +
    badge(mode === 'error' ? '⚠' : '✓ ' + L('вкл', 'on'), mode !== 'error') + '</div>' +
    '<div class="hint">' +
    L(
      'Каждое изменение сохраняется на устройстве: подписанный снимок плюс до 4 резервных копий в защищённом хранилище браузера.',
      'Every change is saved on the device: a signed snapshot plus up to 4 backups in the browser vault.'
    ) +
    '</div>' +
    kv(L('Сохранено', 'Saved'), savedAt ? clock(savedAt, lang()) : '—') +
    kv(L('Подпись данных', 'Data signature'), getLastAlg() === 'hmac' ? 'HMAC-SHA256' : getLastAlg() === 'fnv' ? 'FNV-seal' : '—') +
    '<div class="set-label" style="margin-top:6px">🗄 ' + L('Резервные копии', 'Backups') + '</div>' +
    '<div id="backup-list" class="backup-list"><div class="hint">…</div></div></div>';

  const devs = Object.entries(s.meta.devices)
    .sort((a, b) => (b[1].lastSeen || 0) - (a[1].lastSeen || 0))
    .map(
      ([id, d]) =>
        '<div class="dev-row"><span class="dn">' + esc(d.name || 'Device') + '</span>' +
        (id === s.meta.deviceId ? '<span class="self-badge">' + L('это устройство', 'this device') + '</span>' : '') +
        '<span class="dt">' + (d.lastSeen ? dtFull(d.lastSeen, lang()) : '') + '</span></div>'
    )
    .join('');

  const syncCard =
    '<div class="card set-group"><div class="set-label">🛰 ' + L('Перенос на другое устройство', 'Transfer to another device') + '</div>' +
    '<div class="steps"><div class="step"><span class="sn">1</span><br>' + L('Создай код', 'Create code') + '</div>' +
    '<div class="step"><span class="sn">2</span><br>' + L('Передай код', 'Transfer it') + '</div>' +
    '<div class="step"><span class="sn">3</span><br>' + L('Вставь — объединится', 'Paste — it merges') + '</div></div>' +
    '<div class="hint">' +
    L(
      'Код содержит весь аккаунт: прогресс, цели, заметки, календарь и индекс. Данные объединяются умным слиянием — ничего не теряется.',
      'The code carries the whole account. Data is merged intelligently — nothing is lost.'
    ) +
    '</div>' +
    '<div class="set-label" style="margin-top:4px">' + L('Название устройства', 'Device name') + '</div>' +
    '<div class="set-row"><input class="g-search" id="dev-name" name="device-name" maxlength="24" value="' + esc(s.meta.deviceName) + '"></div>' +
    '<div style="display:flex;flex-direction:column;gap:6px">' + devs + '</div>' +
    '<div class="field"><label for="sync-pass">' + L('Код доступа (необязательно)', 'Access code (optional)') + '</label>' +
    '<input id="sync-pass" name="sync-pass" type="password" placeholder="' + L('Мин. 6 символов — шифрует AES-256', 'Min. 6 chars — AES-256') + '" autocomplete="new-password"></div>' +
    '<button class="btn primary full" data-a="sync-create"' + (ui.syncBusy ? ' disabled' : '') + '>' +
    (ui.syncBusy ? '⏳ ' + L('Создаю…', 'Creating…') : '🛰 ' + L('Создать код синхронизации', 'Create sync code')) + '</button>' +
    (ui.syncCode
      ? '<textarea class="code-box" id="sync-out" name="sync-out" readonly aria-label="' + L('Код синхронизации', 'Sync code') + '">' + esc(ui.syncCode) + '</textarea>' +
        '<div class="set-row"><button class="btn success" style="flex:1" data-a="sync-copy">📋 ' + L('Копировать', 'Copy') + '</button>' +
        '<button class="btn ghost" style="flex:1" data-a="sync-download">💾 ' + L('Скачать', 'Download') + '</button></div>'
      : '') +
    '<div class="set-label" style="margin-top:8px">📥 ' + L('Вставить код', 'Paste a code') + '</div>' +
    '<textarea class="code-box" id="sync-in" name="sync-in" placeholder="VQ4.…" aria-label="' + L('Код синхронизации', 'Sync code') + '"></textarea>' +
    '<div class="field"><input id="sync-in-pass" name="sync-in-pass" type="password" placeholder="' + L('Код доступа, если зашифрован', 'Access code, if encrypted') + '" autocomplete="off"></div>' +
    '<button class="btn gold full" data-a="sync-import">🔄 ' + L('Синхронизировать', 'Synchronize') + '</button></div>';

  const inc = s.security.incidents
    .slice(0, 3)
    .map(
      (i) =>
        '<div class="feed-row down"><span class="feed-ico">🛑</span><span class="feed-label">' +
        (i.kind === 'code' ? L('вмешательство в код', 'code tampering') : L('вмешательство в данные', 'data tampering')) +
        '</span><span class="feed-time">' + dtFull(i.ts, lang()) + '</span></div>'
    )
    .join('');

  const sec =
    '<div class="card set-group"><div class="set-label">🛡 ' + L('Защита', 'Protection') + '</div>' +
    '<div class="sec-row"><span class="sl">' + L('PIN-защита входа', 'PIN lock') + '</span>' +
    badge(lock ? '🔐 ' + L('включена', 'enabled') + (lock.alg === 'pbkdf2' ? ' · PBKDF2-150k' : '') : '—', !!lock) + '</div>' +
    '<div class="set-row">' +
    (lock
      ? '<button class="btn ghost" style="flex:1" data-a="pin-off-open">' + L('Снять PIN', 'Remove PIN') + '</button>' +
        '<button class="btn primary" style="flex:1" data-a="lock-now">🔒 ' + L('Заблокировать', 'Lock now') + '</button>'
      : '<button class="btn primary full" data-a="pin-open">🔐 ' + L('Установить PIN', 'Set PIN') + '</button>') +
    '</div>' +
    '<div class="hint">' + L('PIN хэшируется PBKDF2 (150 000 итераций) и хранится только на устройстве.', 'The PIN is hashed with PBKDF2 (150k iterations) and stored only on this device.') + '</div>' +
    '<div class="set-label" style="margin-top:4px">' + L('Журнал проверок', 'Check log') + '</div>' +
    (inc || '<div class="hint">✓ ' + L('Нарушений не обнаружено', 'No violations detected') + '</div>') +
    '</div>';

  const upd =
    '<div class="card set-group"><div class="set-label">🚀 ' + L('Версия и обновления', 'Version & updates') + '</div>' +
    kv(L('Версия', 'Version'), APP_VERSION) + kv(L('Схема данных', 'Data schema'), 'v' + SCHEMA) +
    '<div class="hint">' +
    L(
      'Данные хранятся отдельно от кода и подписаны. При выходе новой версии прогресс переносится автоматически, создавая копию старой схемы.',
      'Data lives separately from the code and is signed. New versions migrate progress automatically and back up the old schema.'
    ) +
    '</div><div class="set-row"><button class="btn ghost" style="flex:1" data-a="changelog-open">✨ ' + L('Что нового', 'What’s new') + '</button>' +
    '<button class="btn ghost" style="flex:1" data-a="install" data-install hidden>📲 ' + L('Установить', 'Install') + '</button></div></div>';

  return '<div class="screen">' + head + acc + auto + syncCard + sec + upd + '</div>';
}

export async function fillBackups(): Promise<void> {
  const box = document.getElementById('backup-list');
  if (!box) return;
  const rows = await backupAll();
  const again = document.getElementById('backup-list');
  if (!again) return;
  again.innerHTML = rows.length
    ? rows
        .map(
          (r) =>
            '<div class="backup-row"><span>🗄</span><span class="bt">' + dtFull(r.ts, lang()) + '</span>' +
            '<button class="btn ghost small" data-a="restore-backup" data-ts="' + r.ts + '">' + L('Восстановить', 'Restore') + '</button></div>'
        )
        .join('')
    : '<div class="hint">' + L('Копий пока нет — появятся после первых сохранений', 'No backups yet — they appear after the first saves') + '</div>';
}

export function syncFileStamp(): string {
  return dateStr(dayNow());
}

export function syncSectionTitle(t: string): string {
  return sectionTitle(t);
}