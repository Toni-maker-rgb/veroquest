import test from 'node:test';
import assert from 'node:assert/strict';
import { freshState, hydrate, migrateV1, migrateV3 } from '../../draft-public/js/infrastructure/migrations/migrations.js';
import { SCHEMA } from '../../draft-public/js/domain/catalog.js';
import { totalTasks, totalNotes } from '../../draft-public/js/domain/progression/stats.js';

test('freshState создаёт полную схему v4', () => {
  const s = freshState('Test');
  assert.equal(s.v, SCHEMA);
  assert.equal(s.asset.value, 1000);
  assert.equal(Object.keys(s.cats).length, 5);
  assert.equal(s.onboarded, false);
  assert.ok(s.meta.deviceId);
});

test('hydrate дозаполняет отсутствующие поля', () => {
  const s = hydrate({ lang: 'en', name: 'Alex', coins: 7 }, 'Test');
  assert.equal(s.lang, 'en');
  assert.equal(s.name, 'Alex');
  assert.equal(s.coins, 7);
  assert.equal(s.asset.value, 1000);
  assert.equal(s.v, SCHEMA);
  assert.ok(Array.isArray(s.goals));
});

test('migrateV1 переносит имя, XP, монеты, журнал и legacy-задания', () => {
  const p = {
    lang: 'ru',
    playerName: 'Тест',
    playerXP: 250,
    playerBalance: 3,
    onboardingComplete: true,
    globalStreak: 2,
    globalStreakBest: 5,
    tasks: { tr1: { total: 4 }, tr2: { total: 6 } },
    categories: { training: { stat: 10, streak: 2, lastDay: 5, cp: 3 } },
    journal: [{ id: 'j1', date: '2026-01-05', text: 'привет', mood: 2 }],
    habits: [{ name: 'Вода', emoji: '💧', history: { '2026-01-05': true } }]
  };
  const s = migrateV1(p, 'Test');
  assert.equal(s.name, 'Тест');
  assert.equal(s.xp, 250);
  assert.equal(s.coins, 3);
  assert.equal(s.onboarded, true);
  assert.equal(s.counters.legacyTasks, 10);
  assert.equal(totalTasks(s), 10);
  assert.equal(totalNotes(s), 1);
  assert.equal(s.cats.training.done, 10);
  assert.equal(s.habits.length, 1);
  assert.ok(s.level > 1);
});

test('migrateV3 поднимает схему до v4 и сохраняет прогресс', () => {
  const old = freshState('Old');
  old.v = 3;
  old.coins = 55;
  old.streak = { n: 3, best: 12, lastDay: 100 };
  const s = migrateV3(old, 'Test');
  assert.equal(s.v, SCHEMA);
  assert.equal(s.coins, 55);
  assert.equal(s.streak.best, 12);
  assert.equal(s.prefs.theme, 'default');
});