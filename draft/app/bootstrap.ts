import { S, setState, commit, subscribe, notify, persistNow, flushSync, onSaveStatus } from './app-state.ts';
import { initRouter, onRoute, navigate, getRoute, syncHash } from './router.ts';
import { initPwa, installPWA } from './pwa.ts';
import { freshState, hydrate, migrateV1, migrateV2, migrateV3, guessDevice } from '../infrastructure/migrations/migrations.ts';
import { readRaw, verifyEnv, clearRaw, legacyRaw } from '../infrastructure/storage/storage.ts';
import { backupAll, backupGet, backupPut } from '../infrastructure/backup/backup.ts';
import { makeEnvelope } from '../infrastructure/storage/storage.ts';
import { dropDatabases } from '../infrastructure/indexed-db/idb.ts';
import { makeSyncCode, parseSyncCode, mergeState } from '../infrastructure/sync/sync.ts';
import { hashOf, uid } from '../security/validation/validation.ts';
import { getLock, setPin, removePin, verifyPin, validPinFormat, isUnlockedSession, markUnlocked, clearUnlocked } from '../security/pin-lock/pin-lock.ts';
import { activate, isPro, requirePro } from '../security/licensing/licensing.ts';
import { validateStreak } from '../domain/streaks/streaks.ts';
import { processDays } from '../domain/assets/assets.ts';
import { ensureQuest, ensureEvent, loginBonus, ensureDay } from '../domain/progression/daily.ts';
import { levelLoop } from '../domain/progression/progression.ts';
import { checkAch, setAchQuiet } from '../domain/achievements/achievements.ts';
import { acceptChallenge, completeChallenge, cancelChallenge, expireCheck, reroll } from '../domain/tasks/tasks.ts';
import { createGoal, updateGoal, goalProgress, extendGoal, moveGoal, reorderGoal, removeGoal, bulkComplete, bulkRemove } from '../domain/goals/goals.ts';
import { addHabit, toggleHabit, removeHabit } from '../domain/habits/habits.ts';
import { seedDemo } from '../domain/progression/demo.ts';
import * as focus from '../features/focus/focus.ts';
import { handleFiles, removePhoto, photoGet, clearPhotoUrls } from '../features/photos/photos.ts';
import { buy, exportJson, exportCsv, toggleTheme, shareCard, shareProgress, copyText } from '../features/profile/profile.ts';
import { addNote, saveNoteEdit, deleteNote, setMood } from '../ui/screens/calendar.ts';
import { toggleBulk } from '../ui/screens/goals.ts';
import { render, updateTimers, updateCampaign, setCommands, filteredCommands, focusCmdk } from '../ui/render.ts';
import { renderModal, readGoalDraft } from '../ui/modals/index.ts';
import { getUi, closeOverlays, selectedIds, clearSelection } from '../ui/ui-state.ts';
import { toast, sound, confetti, fxSize, snowStart, snowSize, flushToasts, runToastAction } from '../ui/components/feedback.ts';
import { paintCharts } from '../ui/components/charts.ts';
import { L } from '../ui/i18n.ts';
import { APP_VERSION, BOOSTY, LOCK_KEY, SESS_KEY, SAVE_KEY, CATS } from '../domain/catalog.ts';
import { dayNow, dateStr } from '../domain/time.ts';
import type { AppState, CategoryId, GoalCategory, GoalFilter, GoalSort, PomoMode, ScreenId } from '../domain/types.ts';

let searchTimer: ReturnType<typeof setTimeout> | null = null;

function debouncedRender(): void {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    searchTimer = null;
    render();
  }, 170);
}

function postLoad(): void {
  validateStreak(true);
  processDays();
  loginBonus();
  ensureQuest();
  ensureEvent();
  expireCheck();
  focus.resumeAfterLoad();
}

function registerDevice(): void {
  const s = S();
  s.meta.devices[s.meta.deviceId] = { name: s.meta.deviceName, lastSeen: Date.now() };
}

function wipeAll(): void {
  try {
    clearRaw();
    localStorage.removeItem(LOCK_KEY);
    localStorage.removeItem('Veroquest_v2');
    localStorage.removeItem('LifeRPG_SaveData');
    sessionStorage.removeItem(SESS_KEY);
  } catch {
    /* ignore */
  }
  dropDatabases();
  const device = guessDevice();
  setState(freshState(device));
  const ui = getUi();
  closeOverlays();
  ui.locked = false;
  ui.syncCode = '';
  ui.gQuery = '';
  ui.noteQuery = '';
  ui.monthOffset = 0;
  clearSelection();
  navigate('today');
  commit();
  toast(L('Чистый лист. Играй честно.', 'A blank page. Play honestly.'), 'ice');
  render();
}

function obFinish(demo: boolean): void {
  const ui = getUi();
  const s = S();
  s.name = ui.ob.name.trim() || L('Герой', 'Hero');
  s.onboarded = true;
  s.coins += 3;
  s.xp += 10;
  levelLoop();
  if (demo) {
    setAchQuiet(true);
    seedDemo();
    setAchQuiet(false);
    checkAch();
  }
  s.lastLogin = dayNow();
  s.loginStreak = 1;
  commit();
  ensureQuest();
  ensureEvent();
  ui.ob = { step: 1, name: '', cats: [], pledge: false };
  navigate('today');
  sound('goal');
  confetti(100);
  toast(L('⚔️ Добро пожаловать', '⚔️ Welcome') + ', ' + s.name + '! +3 🪙', 'gold');
  if (demo) setTimeout(() => toast(L('Это демо-история. Твоя начнётся с первого задания.', 'This is a demo history. Yours starts with the first task.'), 'ice'), 1400);
  checkAch();
  render();
}

async function doSyncImport(code: string, pass: string): Promise<void> {
  const ui = getUi();
  try {
    const env = await parseSyncCode(code, pass);
    if (hashOf(env.data) === hashOf(S())) {
      toast(L('Уже актуально — объединять нечего', 'Already up to date — nothing to merge'), 'ice');
      return;
    }
    const { merged, rep } = mergeState(S(), env.data);
    setState(merged);
    levelLoop();
    registerDevice();
    S().meta.lastSync = Date.now();
    S().counters.syncs++;
    commit();
    ensureQuest();
    ensureEvent();
    checkAch();
    ui.syncCode = '';
    sound('goal');
    confetti(70);
    toast(
      L('Синхронизировано', 'Synchronized') + ' · +' + rep.goals + ' ' + L('целей', 'goals') + ' · +' + rep.notes + ' ' + L('заметок', 'notes') + ' · +' + rep.days + ' ' + L('дней', 'days'),
      'success'
    );
    render();
  } catch (e) {
    sound('error');
    toast((e as Error).message === 'pass' ? L('Неверный код доступа', 'Wrong access code') : L('Код повреждён или не от Veroquest', 'Code corrupted or not from Veroquest'), 'error');
  }
}

async function restoreBackup(ts: number): Promise<void> {
  const b = await backupGet(ts);
  if (!b || !(await verifyEnv(b.env))) {
    toast(L('Копия повреждена', 'Backup corrupted'), 'error');
    return;
  }
  await backupPut(await makeEnvelope(S()));
  setState(hydrate(b.env.data, guessDevice()));
  registerDevice();
  postLoad();
  commit();
  closeOverlays();
  sound('ice');
  toast(L('Восстановлено из копии', 'Restored from backup'), 'success');
  render();
}

function buildCommands(): void {
  const go = (screen: ScreenId) => () => {
    closeOverlays();
    navigate(screen);
    render();
  };
  setCommands([
    { t: L('Сегодня', 'Today'), k: '1', run: go('today') },
    { t: L('Активы', 'Assets'), k: '2', run: go('assets') },
    { t: L('📊 Инсайты (Pro)', '📊 Insights (Pro)'), k: '', run: go('insights') },
    { t: L('Календарь', 'Calendar'), k: '3', run: go('calendar') },
    { t: L('Цели', 'Goals'), k: '4', run: go('goals') },
    { t: L('Профиль', 'Profile'), k: '5', run: go('profile') },
    { t: L('Синхронизация и защита', 'Sync & protection'), k: '6', run: go('sync') },
    {
      t: L('＋ Новая цель', '＋ New goal'),
      k: 'N',
      run: () => {
        getUi().modal = { type: 'goalForm' };
        render();
      }
    },
    { t: L('🖼 Карточка отчёта', '🖼 Report card'), k: '', run: () => void shareCard(false) },
    { t: L('📤 Экспорт JSON', '📤 Export JSON'), k: '', run: () => void exportJson() },
    { t: L('📤 CSV-экспорт (Pro)', '📤 CSV export (Pro)'), k: '', run: () => exportCsv() },
    {
      t: L('🔊 Звук вкл/выкл', '🔊 Toggle sound'),
      k: '',
      run: () => {
        S().sound = !S().sound;
        commit();
        if (S().sound) sound('tap');
        render();
      }
    },
    {
      t: L('🌑 OLED-тема (Pro)', '🌑 OLED theme (Pro)'),
      k: '',
      run: () => {
        toggleTheme();
        render();
      }
    },
    {
      t: L('☕ Поддержать проект', '☕ Support the project'),
      k: '',
      run: () => {
        getUi().modal = { type: 'donate' };
        render();
      }
    },
    {
      t: L('🔑 Активировать Pro', '🔑 Activate Pro'),
      k: '',
      run: () => {
        getUi().modal = { type: 'pro' };
        render();
      }
    },
    { t: L('📲 Установить приложение', '📲 Install app'), k: '', run: () => void installPWA() }
  ]);
}

function openCmdk(): void {
  const ui = getUi();
  ui.cmdk = true;
  ui.cmdkQuery = '';
  ui.cmdkIndex = 0;
  buildCommands();
  render();
  focusCmdk();
}

function closeCmdk(): void {
  const ui = getUi();
  ui.cmdk = false;
  document.getElementById('cmdk')?.remove();
  render();
}

function runCommand(i: number): void {
  const list = filteredCommands();
  const c = list[i];
  if (!c) return;
  closeCmdk();
  c.run();
}

function val(id: string): string {
  const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
  return el ? el.value : '';
}

function handleClick(e: MouseEvent): void {
  const target = e.target as HTMLElement | null;
  const el = target && target.closest ? (target.closest('[data-a]') as HTMLElement | null) : null;
  if (!el) return;
  const a = el.dataset.a || '';
  const ui = getUi();
  const cat = (el.dataset.cat || 'training') as CategoryId;
  const id = el.dataset.id || '';

  switch (a) {
    case 'sound-toggle':
      S().sound = !S().sound;
      commit();
      if (S().sound) sound('tap');
      render();
      break;
    case 'install':
      void installPWA();
      break;
    case 'mirror-dismiss':
      S().mirrorDismissedDay = dayNow();
      commit();
      sound('tap');
      render();
      break;
    case 'go-cat':
      navigate('category', cat);
      sound('tap');
      render();
      break;
    case 'accept':
      acceptChallenge(cat, id);
      render();
      break;
    case 'finish':
      completeChallenge(cat, id);
      render();
      break;
    case 'abort':
      cancelChallenge(id);
      render();
      break;
    case 'reroll':
      reroll(cat);
      render();
      break;
    case 'ins-window':
      getUi().insightsWindow = Number(el.dataset.n || 365) === 90 ? 90 : 365;
      sound('tap');
      render();
      break;
    case 'range':
      S().prefs.range = Number(el.dataset.n || 30);
      commit();
      sound('tap');
      render();
      break;
    case 'how-toggle':
      ui.assetsHow = !ui.assetsHow;
      sound('tap');
      render();
      break;
    case 'pomo-mode':
      focus.setMode((el.dataset.mode || 'focus') as PomoMode);
      render();
      break;
    case 'pomo-toggle':
      focus.toggle();
      render();
      break;
    case 'pomo-reset':
      focus.reset();
      render();
      break;
    case 'cal-prev':
      ui.monthOffset--;
      sound('tap');
      render();
      break;
    case 'cal-next':
      ui.monthOffset++;
      sound('tap');
      render();
      break;
    case 'cal-today':
      ui.monthOffset = 0;
      sound('tap');
      render();
      break;
    case 'open-day':
      clearPhotoUrls();
      ui.drawer = { type: 'day', d: Number(el.dataset.d || dayNow()) };
      ui.editNote = null;
      ui.noteDraft = '';
      sound('tap');
      render();
      break;
    case 'mood':
      setMood(Number(el.dataset.d), Number(el.dataset.v));
      render();
      break;
    case 'note-add':
      addNote(Number(el.dataset.d));
      render();
      break;
    case 'note-edit':
      ui.editNote = id;
      render();
      break;
    case 'note-cancel-edit':
      ui.editNote = null;
      render();
      break;
    case 'note-save-edit':
      saveNoteEdit(Number(el.dataset.d), id);
      render();
      break;
    case 'note-del':
      deleteNote(Number(el.dataset.d), id);
      render();
      break;
    case 'photo-trigger':
      (document.getElementById('photo-file') as HTMLInputElement | null)?.click();
      break;
    case 'photo-open':
      void photoGet(id).then((row) => {
        if (row) {
          ui.lightbox = row;
          render();
        }
      });
      break;
    case 'photo-del':
      void removePhoto(id).then(() => {
        if (ui.lightbox && ui.lightbox.id === id) ui.lightbox = null;
        render();
      });
      break;
    case 'lb-close':
      ui.lightbox = null;
      render();
      break;
    case 'close-drawer':
      ui.drawer = null;
      ui.editNote = null;
      clearPhotoUrls();
      render();
      break;
    case 'backdrop-drawer':
      if (e.target === el) {
        ui.drawer = null;
        clearPhotoUrls();
        render();
      }
      break;
    case 'close-modal': {
      const dlg = document.getElementById('vq-modal') as HTMLDialogElement | null;
      if (dlg && dlg.open) {
        try {
          dlg.close();
        } catch {
          /* ignore */
        }
      }
      ui.modal = null;
      render();
      break;
    }
    case 'goals-tab':
      S().prefs.goalsTab = el.dataset.tab === 'habits' ? 'habits' : 'goals';
      commit();
      sound('tap');
      render();
      break;
    case 'g-filter':
      S().prefs.gFilter = (el.dataset.f || 'all') as GoalFilter;
      commit();
      sound('tap');
      render();
      break;
    case 'goal-new':
      ui.modal = { type: 'goalForm' };
      sound('tap');
      render();
      break;
    case 'goal-open':
      ui.drawer = { type: 'goal', id };
      sound('tap');
      render();
      break;
    case 'goal-edit':
      ui.modal = { type: 'goalForm', id };
      render();
      break;
    case 'goal-inc':
      goalProgress(id, 1);
      render();
      break;
    case 'goal-dec':
      goalProgress(id, -1);
      render();
      break;
    case 'goal-apply': {
      const v = parseInt(val('goal-custom'), 10);
      if (v > 0) goalProgress(id, v);
      render();
      break;
    }
    case 'goal-extend':
      extendGoal(id);
      render();
      break;
    case 'goal-up':
      moveGoal(id, -1);
      render();
      break;
    case 'goal-down':
      moveGoal(id, 1);
      render();
      break;
    case 'goal-del':
      removeGoal(id);
      ui.drawer = null;
      render();
      break;
    case 'goal-submit': {
      const d = readGoalDraft();
      let err = '';
      if (!d.title) err = L('Дай цели название', 'Give the goal a title');
      else if (!(d.target >= 1)) err = L('Цель должна быть ≥ 1', 'Target must be ≥ 1');
      else if (d.deadline === null || d.deadline < dayNow()) err = L('Выбери дедлайн не в прошлом', 'Pick a deadline not in the past');
      if (err) {
        if (ui.modal) ui.modal.err = err;
        render();
        break;
      }
      const draft = { title: d.title, cat: d.cat as GoalCategory, target: d.target, unit: d.unit, deadline: d.deadline as number, linked: d.linked };
      if (id) updateGoal(id, draft);
      else createGoal(draft);
      ui.modal = null;
      render();
      break;
    }
    case 'bulk-toggle':
      toggleBulk();
      render();
      break;
    case 'bulk-pick':
      ui.selected[id] = !ui.selected[id];
      render();
      break;
    case 'bulk-clear':
      clearSelection();
      render();
      break;
    case 'bulk-done': {
      const n = bulkComplete(selectedIds());
      clearSelection();
      toast(L('Завершено целей: ', 'Goals completed: ') + n, 'success');
      render();
      break;
    }
    case 'bulk-del':
      bulkRemove(selectedIds());
      clearSelection();
      render();
      break;
    case 'view-save':
      ui.modal = { type: 'viewSave' };
      render();
      break;
    case 'view-save-ok': {
      const name = val('view-name').trim() || L('Вид', 'View');
      const s = S();
      ui.views.push({ id: uid(), name, filter: s.prefs.gFilter, sort: s.prefs.gSort, query: ui.gQuery });
      ui.modal = null;
      toast(L('Вид сохранён', 'View saved'), 'success');
      render();
      break;
    }
    case 'view-apply': {
      const v = ui.views.find((x) => x.id === id);
      if (v) {
        S().prefs.gFilter = v.filter as GoalFilter;
        S().prefs.gSort = v.sort as GoalSort;
        ui.gQuery = v.query;
        commit();
        sound('tap');
        render();
      }
      break;
    }
    case 'view-del':
      ui.views = ui.views.filter((x) => x.id !== id);
      render();
      break;
    case 'habit-add': {
      const h = addHabit(val('habit-emoji'), val('habit-name'));
      if (h) render();
      break;
    }
    case 'habit-toggle':
      toggleHabit(id, el.dataset.k || '');
      render();
      break;
    case 'habit-del':
      removeHabit(id);
      render();
      break;
    case 'buy':
      buy((el.dataset.k || 'freeze') as 'freeze');
      render();
      break;
    case 'name-open':
      ui.modal = { type: 'name' };
      render();
      break;
    case 'name-save': {
      const v = val('name-input').trim();
      if (v) {
        S().name = v;
        commit();
        ui.modal = null;
        toast(L('Имя обновлено', 'Name updated'), 'success');
        render();
      }
      break;
    }
    case 'export':
      void exportJson();
      break;
    case 'import-trigger':
      (document.getElementById('import-file') as HTMLInputElement | null)?.click();
      break;
    case 'csv':
      exportCsv();
      break;
    case 'theme':
      toggleTheme();
      render();
      break;
    case 'share':
      shareProgress();
      break;
    case 'share-card':
      void shareCard(false);
      break;
    case 'year-card':
      void shareCard(true);
      break;
    case 'pro-open':
      ui.modal = { type: 'pro' };
      sound('tap');
      render();
      break;
    case 'pro-file-trigger':
      (document.getElementById('pro-file') as HTMLInputElement | null)?.click();
      break;
    case 'pro-activate': {
      const code = val('pro-code');
      void activate(code).then((ok) => {
        if (ok) ui.modal = null;
        render();
      });
      break;
    }
    case 'donate-open':
      ui.modal = { type: 'donate' };
      sound('tap');
      render();
      break;
    case 'boosty':
      window.open(BOOSTY, '_blank', 'noopener');
      break;
    case 'changelog-open':
      ui.modal = { type: 'changelog' };
      sound('tap');
      render();
      break;
    case 'sync-create': {
      if (ui.syncBusy) break;
      ui.syncBusy = true;
      render();
      const pass = val('sync-pass');
      makeSyncCode(S(), pass)
        .then((code) => {
          ui.syncCode = code;
          ui.syncBusy = false;
          sound('ice');
          toast(pass.length >= 6 ? '🔒 ' + L('Код зашифрован AES-GCM', 'Code encrypted with AES-GCM') : L('Код синхронизации готов', 'Sync code is ready'), 'success');
          render();
        })
        .catch(() => {
          ui.syncBusy = false;
          toast(L('Не удалось создать код', 'Could not create the code'), 'error');
          render();
        });
      break;
    }
    case 'sync-copy':
      copyText(ui.syncCode);
      break;
    case 'sync-download': {
      if (!ui.syncCode) break;
      const blob = new Blob([ui.syncCode], { type: 'text/plain' });
      const a2 = document.createElement('a');
      a2.href = URL.createObjectURL(blob);
      a2.download = 'veroquest-' + dateStr(dayNow()) + '.vqsync';
      a2.click();
      setTimeout(() => URL.revokeObjectURL(a2.href), 3000);
      break;
    }
    case 'sync-import': {
      const code = val('sync-in').trim();
      if (!code) {
        toast(L('Вставь код', 'Paste a code'), 'error');
        break;
      }
      void doSyncImport(code, val('sync-in-pass'));
      break;
    }
    case 'restore-backup':
      ui.modal = {
        type: 'confirm',
        title: L('Восстановить копию?', 'Restore this backup?'),
        text: L('Текущее состояние тоже будет сохранено в копию перед откатом.', 'The current state will be backed up before rolling back.'),
        op: 'restore',
        ts: Number(el.dataset.ts || 0)
      };
      render();
      break;
    case 'pin-open':
      ui.modal = { type: 'pinSet' };
      sound('tap');
      render();
      break;
    case 'pin-save': {
      const p1 = val('pin1').trim();
      const p2 = val('pin2').trim();
      if (!validPinFormat(p1) || p1 !== p2) {
        if (ui.modal) ui.modal.err = L('PIN не совпадает или короче 4 цифр', 'PINs do not match or are too short');
        render();
        break;
      }
      void setPin(p1).then(() => {
        S().security.pinEver = true;
        commit();
        ui.modal = null;
        checkAch();
        sound('ice');
        toast(L('PIN установлен — вход защищён', 'PIN set — entry protected'), 'success');
        render();
      });
      break;
    }
    case 'pin-off-open':
      ui.modal = { type: 'pinOff' };
      render();
      break;
    case 'pin-off-save': {
      const cur = val('pin-cur').trim();
      void verifyPin(cur).then((ok) => {
        if (!ok) {
          if (ui.modal) ui.modal.err = L('Неверный PIN', 'Wrong PIN');
          sound('error');
          render();
          return;
        }
        removePin();
        ui.modal = null;
        sound('tap');
        toast(L('PIN снят', 'PIN removed'), 'ice');
        render();
      });
      break;
    }
    case 'lock-now':
      clearUnlocked();
      ui.locked = true;
      ui.lockErr = false;
      closeOverlays();
      sound('ice');
      render();
      break;
    case 'unlock': {
      const v = val('unlock-input').trim();
      void verifyPin(v).then((ok) => {
        if (ok) {
          ui.locked = false;
          ui.lockErr = false;
          markUnlocked();
          sound('task');
          render();
          flushToasts();
        } else {
          ui.lockErr = true;
          sound('error');
          render();
        }
      });
      break;
    }
    case 'unlock-reset':
      ui.modal = {
        type: 'confirm',
        title: L('Сбросить защищённый профиль?', 'Reset protected profile?'),
        text: L('PIN и все данные будут удалены безвозвратно.', 'The PIN and all data will be erased for good.'),
        op: 'wipe'
      };
      render();
      break;
    case 'reset-open':
      ui.modal = {
        type: 'confirm',
        title: L('Сбросить прогресс?', 'Reset all progress?'),
        text: L('Вся история, цели, заметки и индекс будут удалены безвозвратно. Это тоже сделка — с самим собой.', 'All history, goals, notes and the index will be erased for good. That is also a trade — with yourself.'),
        op: 'reset'
      };
      render();
      break;
    case 'confirm-ok': {
      const op = ui.modal && ui.modal.op;
      const ts = ui.modal && ui.modal.ts;
      const data = ui.modal && ui.modal.data;
      ui.modal = null;
      if (op === 'reset' || op === 'wipe') wipeAll();
      else if (op === 'restore' && ts) void restoreBackup(ts);
      else if (op === 'import' && data) {
        setState(hydrate(data as never, guessDevice()));
        registerDevice();
        postLoad();
        commit();
        toast(L('Данные импортированы', 'Data imported'), 'success');
        render();
      } else render();
      break;
    }
    case 'hard-reset':
      wipeAll();
      break;
    case 'toast-act':
      runToastAction(el.dataset.tid || '');
      el.closest('.toast')?.remove();
      render();
      break;
    case 'cmdk-open':
      openCmdk();
      break;
    case 'cmdk-run':
      runCommand(Number(el.dataset.i || 0));
      break;
    case 'ob-next': {
      const o = ui.ob;
      if (o.step === 1) {
        const v = val('ob-name').trim();
        if (!v) {
          toast(L('Представься, герой', 'Introduce yourself, hero'), 'error');
          sound('error');
          break;
        }
        o.name = v;
        o.step = 2;
        sound('tap');
        render();
      } else if (o.step === 2) {
        if (o.cats.length < 2) {
          toast(L('Выбери хотя бы две сферы', 'Pick at least two areas'), 'error');
          break;
        }
        o.step = 3;
        sound('tap');
        render();
      }
      break;
    }
    case 'ob-back':
      if (ui.ob.step > 1) {
        ui.ob.step--;
        sound('tap');
        render();
      }
      break;
    case 'ob-cat': {
      const o = ui.ob;
      if (o.cats.includes(cat)) o.cats = o.cats.filter((x) => x !== cat);
      else o.cats.push(cat);
      sound('tap');
      render();
      break;
    }
    case 'ob-demo':
      if (ui.ob.pledge) obFinish(true);
      break;
    case 'ob-fresh':
      if (ui.ob.pledge) obFinish(false);
      break;
    default:
      break;
  }
}

function handleInput(e: Event): void {
  const t = e.target as HTMLInputElement | null;
  if (!t || !t.id) return;
  const ui = getUi();
  if (t.id === 'g-q') {
    ui.gQuery = t.value;
    debouncedRender();
  } else if (t.id === 'note-q') {
    ui.noteQuery = t.value;
    debouncedRender();
  } else if (t.id === 'ob-name') ui.ob.name = t.value;
  else if (t.id === 'note-text') ui.noteDraft = t.value;
  else if (t.id === 'photo-cap') ui.photoCap = t.value;
  else if (t.id === 'cmdk-q') {
    ui.cmdkQuery = t.value;
    ui.cmdkIndex = 0;
    render();
  }
}

function handleChange(e: Event): void {
  const t = e.target as HTMLInputElement | HTMLSelectElement | null;
  if (!t || !t.id) return;
  const ui = getUi();
  if (t.id === 'set-lang') {
    S().lang = t.value === 'en' ? 'en' : 'ru';
    commit();
    buildCommands();
    render();
  } else if (t.id === 'g-sort') {
    S().prefs.gSort = t.value as GoalSort;
    commit();
    render();
  } else if (t.id === 'dev-name') {
    const v = (t as HTMLInputElement).value.trim();
    if (v) {
      S().meta.deviceName = v;
      registerDevice();
      commit();
      toast(L('Название сохранено', 'Name saved'), 'success');
    }
  } else if (t.id === 'ob-pledge') {
    ui.ob.pledge = (t as HTMLInputElement).checked;
    render();
  } else if (t.id === 'photo-file') {
    handleFiles(t as HTMLInputElement, () => render());
  } else if (t.id === 'pro-file') {
    const f = (t as HTMLInputElement).files && (t as HTMLInputElement).files?.[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      void activate(String(rd.result || '')).then((ok) => {
        if (ok) ui.modal = null;
        render();
      });
    };
    rd.readAsText(f);
    (t as HTMLInputElement).value = '';
  } else if (t.id === 'import-file') {
    const f = (t as HTMLInputElement).files && (t as HTMLInputElement).files?.[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => {
      try {
        const txt = String(rd.result).trim();
        if (txt.startsWith('VQ4.')) {
          navigate('sync');
          render();
          await doSyncImport(txt, '');
          return;
        }
        const p = JSON.parse(txt) as { app?: string; data?: never; v?: number; cats?: unknown };
        if (p && p.app === 'veroquest' && p.data) {
          if (await verifyEnv(p as never)) {
            const { merged, rep } = mergeState(S(), p.data);
            setState(merged);
            levelLoop();
            registerDevice();
            S().counters.syncs++;
            commit();
            postLoad();
            checkAch();
            toast(L('Синхронизировано', 'Synchronized') + ' · +' + rep.goals + ' ' + L('целей', 'goals') + ' · +' + rep.notes + ' ' + L('заметок', 'notes'), 'success');
            render();
          } else toast(L('Подпись копии не совпала', 'Backup signature mismatch'), 'error');
        } else if (p && (p.v === 2 || p.v === 3 || p.v === 4) && p.cats) {
          ui.modal = {
            type: 'confirm',
            title: L('Заменить данные?', 'Replace data?'),
            text: L('Текущий прогресс будет заменён данными из файла.', 'Current progress will be replaced with the file data.'),
            op: 'import',
            data: p
          };
          render();
        } else toast(L('Файл не похож на копию Veroquest', 'Not a Veroquest backup'), 'error');
      } catch {
        toast(L('Файл не похож на копию Veroquest', 'Not a Veroquest backup'), 'error');
      }
    };
    rd.readAsText(f);
    (t as HTMLInputElement).value = '';
  }
}

function handleKeydown(e: KeyboardEvent): void {
  const ui = getUi();
  const t = e.target as HTMLElement | null;
  const tag = (t?.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select';

  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K' || e.key === 'л' || e.key === 'Л')) {
    e.preventDefault();
    if (ui.cmdk) closeCmdk();
    else openCmdk();
    return;
  }
  if (ui.cmdk) {
    const list = filteredCommands();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      ui.cmdkIndex = Math.min(list.length - 1, ui.cmdkIndex + 1);
      render();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      ui.cmdkIndex = Math.max(0, ui.cmdkIndex - 1);
      render();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runCommand(ui.cmdkIndex);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeCmdk();
    }
    return;
  }
  if (e.key === 'Escape' && !ui.locked) {
    if (ui.lightbox) {
      ui.lightbox = null;
      render();
    } else if (ui.drawer) {
      ui.drawer = null;
      clearPhotoUrls();
      render();
    }
    return;
  }
  if (e.key === 'Enter') {
    const id = (t as HTMLInputElement | null)?.id || '';
    const map: Record<string, string> = {
      'unlock-input': 'unlock',
      'ob-name': 'ob-next',
      'name-input': 'name-save',
      pin1: 'pin-save',
      pin2: 'pin-save',
      'pin-cur': 'pin-off-save',
      'view-name': 'view-save-ok',
      'pro-code': 'pro-activate'
    };
    if (map[id]) {
      e.preventDefault();
      document.querySelector<HTMLElement>('[data-a="' + map[id] + '"]')?.click();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && id === 'note-text') {
      e.preventDefault();
      document.querySelector<HTMLElement>('[data-a="note-add"]')?.click();
    }
    return;
  }
  if (typing || ui.locked || ui.modal || e.ctrlKey || e.metaKey || e.altKey) return;
  const nav: Record<string, ScreenId> = { '1': 'today', '2': 'assets', '3': 'calendar', '4': 'goals', '5': 'profile', '6': 'sync' };
  if (nav[e.key]) {
    closeOverlays();
    navigate(nav[e.key]);
    render();
    return;
  }
  if (e.key === 'n' || e.key === 'N' || e.key === 'т' || e.key === 'Т') {
    ui.modal = { type: 'goalForm' };
    render();
    return;
  }
  if (e.key === '/') {
    e.preventDefault();
    navigate('goals');
    render();
    setTimeout(() => (document.getElementById('g-q') as HTMLInputElement | null)?.focus(), 80);
  }
}

function handleDragStart(e: DragEvent): void {
  const t = e.target as HTMLElement | null;
  const el = t && t.closest ? (t.closest('[data-drag]') as HTMLElement | null) : null;
  if (!el) return;
  getUi().dragGoal = el.dataset.drag || null;
  try {
    e.dataTransfer?.setData('text/plain', getUi().dragGoal || '');
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  } catch {
    /* ignore */
  }
}

function handleDragOver(e: DragEvent): void {
  const t = e.target as HTMLElement | null;
  const el = t && t.closest ? (t.closest('[data-drag]') as HTMLElement | null) : null;
  const ui = getUi();
  if (!el || !ui.dragGoal) return;
  e.preventDefault();
  document.querySelectorAll('.goal-card.drag-over').forEach((x) => x.classList.remove('drag-over'));
  if (el.dataset.drag !== ui.dragGoal) el.classList.add('drag-over');
}

function handleDrop(e: DragEvent): void {
  const t = e.target as HTMLElement | null;
  const el = t && t.closest ? (t.closest('[data-drag]') as HTMLElement | null) : null;
  const ui = getUi();
  if (!el || !ui.dragGoal) return;
  e.preventDefault();
  reorderGoal(ui.dragGoal, el.dataset.drag || '');
  ui.dragGoal = null;
  render();
}

function handleDragEnd(): void {
  getUi().dragGoal = null;
  document.querySelectorAll('.goal-card.drag-over').forEach((x) => x.classList.remove('drag-over'));
}

let tick = 0;
let uiDay = dayNow();

function heartbeat(): void {
  if (!S().onboarded) return;
  tick++;
  const d = dayNow();
  if (d !== uiDay) {
    uiDay = d;
    S().reroll = {};
    getUi().monthOffset = 0;
    validateStreak(false);
    processDays();
    loginBonus();
    ensureQuest();
    ensureEvent();
    commit();
    render();
  }
  const expired = expireCheck();
  const focusDone = focus.tick();
  if (expired || focusDone) render();
  updateTimers();
  if (tick % 15 === 0) updateCampaign();
  if (tick % 60 === 0) checkAch();
}

export async function bootstrap(): Promise<void> {
  const device = guessDevice();
  const raw = readRaw();
  let loaded: AppState | null = null;
  let src = 'fresh';
  let migrated = false;

  if (raw && raw.app === 'veroquest' && (await verifyEnv(raw))) {
    loaded = raw.data;
    src = 'main';
  } else {
    const bks = await backupAll();
    for (const b of bks) {
      if (await verifyEnv(b.env)) {
        loaded = b.env.data;
        src = 'backup';
        break;
      }
    }
    if (!loaded) {
      const raw2 = legacyRaw('Veroquest_v2');
      if (raw2) {
        try {
          const p = JSON.parse(raw2);
          if (p && p.v === 2) {
            loaded = migrateV2(p, device);
            migrated = true;
          }
        } catch {
          /* ignore */
        }
      }
      if (!loaded) {
        const raw3 = legacyRaw('veroquest.save.v3');
        if (raw3) {
          try {
            const p = JSON.parse(raw3);
            const data = p && p.app === 'veroquest' ? p.data : p;
            if (data && data.cats) {
              loaded = migrateV3(data, device);
              migrated = true;
            }
          } catch {
            /* ignore */
          }
        }
      }
      if (!loaded) {
        const raw1 = legacyRaw('LifeRPG_SaveData');
        if (raw1) {
          try {
            const p = JSON.parse(raw1);
            if (p && p.categories) {
              loaded = migrateV1(p, device);
              migrated = true;
            }
          } catch {
            /* ignore */
          }
        }
      }
      if (!loaded && raw && raw.data) {
        loaded = raw.data;
        src = 'tampered';
      }
    }
  }

  setState(loaded ? hydrate(loaded, device) : freshState(device));
  const s = S();
  if (!s.meta.deviceId) s.meta.deviceId = uid();
  registerDevice();

  const ui = getUi();
  if (migrated) ui.pendingToasts.push([L('📦 Прогресс перенесён из предыдущей версии', '📦 Progress migrated from a previous version'), 'success']);
  if (src === 'backup' && raw) {
    s.security.tampered = true;
    s.security.incidents.unshift({ ts: Date.now(), kind: 'tamper' });
    ui.pendingToasts.push([L('🪞 Данные были изменены извне. Восстановлена последняя честная копия.', '🪞 Data was modified externally. The last honest backup was restored.'), 'mirror']);
  }
  if (src === 'tampered') {
    s.security.tampered = true;
    s.security.incidents.unshift({ ts: Date.now(), kind: 'tamper' });
    ui.pendingToasts.push([L('🪞 Обнаружено вмешательство в данные. Обман приложения — обман себя.', '🪞 Data tampering detected. Cheating the app is cheating yourself.'), 'mirror']);
  }

  const lock = getLock();
  ui.locked = !!(lock && !isUnlockedSession());
  if (s.onboarded) postLoad();
  if (s.onboarded && s.meta.appVersion !== APP_VERSION) {
    s.meta.appVersion = APP_VERSION;
    ui.pendingToasts.push([L('🚀 Обновлено до', '🚀 Upgraded to') + ' ' + APP_VERSION, 'gold']);
    if (!ui.locked) ui.modal = { type: 'changelog' };
  }
  s.meta.appVersion = APP_VERSION;
  uiDay = dayNow();

  initRouter();
  onRoute(() => {
    clearPhotoUrls();
    render();
  });
  subscribe(() => render());
  onSaveStatus(() => {
    const el = document.getElementById('save-state');
    if (!el) return;
    render();
  });

  document.addEventListener('click', handleClick);
  document.addEventListener('input', handleInput);
  document.addEventListener('change', handleChange);
  document.addEventListener('keydown', handleKeydown);
  document.addEventListener('dragstart', handleDragStart);
  document.addEventListener('dragover', handleDragOver);
  document.addEventListener('drop', handleDrop);
  document.addEventListener('dragend', handleDragEnd);

  let resizeT: ReturnType<typeof setTimeout> | null = null;
  window.addEventListener('resize', () => {
    if (resizeT) clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      fxSize();
      snowSize();
      paintCharts(getRoute().screen);
    }, 160);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushSync();
    else heartbeat();
  });
  window.addEventListener('pagehide', () => {
    const p = S().pomo;
    if (p.running) p.left = Math.max(0, Math.round((p.endAt - Date.now()) / 1000));
    flushSync();
  });

  buildCommands();
  fxSize();
  snowStart();
  syncHash();
  commit();
  render();
  if (!ui.locked) flushToasts();
  initPwa();
  setInterval(heartbeat, 1000);
  void persistNow();
}