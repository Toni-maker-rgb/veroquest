# VQ-001 · Инвентаризация Veroquest Legacy → V1.0

Источники истины:
- LEGACY: `app/` монолит v4.3 (тег v4.3-launch-freeze) — формат данных пользователей.
- DRAFT: `src/` 46 TS-модулей — справочник доменных правил, донор для VQ-006…012.
- TARGET: структура ТЗ §5.

## 1. Хранилища LEGACY

| Носитель | Ключ/имя | Содержимое | Целевое место V1.0 |
|---|---|---|---|
| localStorage | `veroquest.save.v4` | подписанный конверт Envelope{v,app,deviceId,updatedAt,data:AppState,sig,alg,watermark} | таблица `metadata` + целостность через `progressEvents`/checksum |
| localStorage | `veroquest.lock.v4` | PIN: {salt,hash,alg:pbkdf2/sha/fnv,ts} | `settings` (security-блок), алгоритм только pbkdf2 |
| localStorage | `veroquest.unlocked` | флаг сессии | sessionStorage-флаг приложения |
| localStorage | `Veroquest_v2`, `LifeRPG_SaveData` | legacy v2/v1 | вход миграций VQ-005 |
| IndexedDB | `veroquest-vault` / `snapshots` | до 4 резервных конвертов | `backup`-сервис Dexie, таблица `metadata.backups` |
| IndexedDB | `veroquest-media` / `photos` (в старом SW также store `ph`) | фото-blobs | таблица `media` (единый MediaService, крит-4) |

## 2. Карта полей AppState → таблицы V1.0

| LEGACY путь | Тип | V1.0 таблица.поле | Трансформация |
|---|---|---|---|
| name, lang, prefs.theme, prefs.weekStartsOn(нет), sound | scalar | `profiles` + `settings` | создаётся один профиль id=legacy; weekStartsOn=1, timezone=local |
| level, xp, coins | number | **не переносятся числом**: синтез `progressEvents` | XP: из days[].log (событие task_complete, points=x); монеты: агрегат-событие legacy_grant; level пересчитывается формулой v1 |
| cats[cat].{cp,done,streak,lastDay} | map | `categories`(isSystem) + агрегаты из событий | cp(done%10) восстанавливается из счётчика событий |
| tasks[id].{lastDay,total} | map | `quests` (системные шаблоны) + счётчики событий | id шаблона = catalog id |
| active[id].{cat,start,deadline} | map | `quests` status=active + `metadata.timers` | endAt-метки сохраняются |
| cooldown, reroll | map | `metadata` (quest-mechanics) | — |
| combo, quest, event | obj | `metadata.daily` | детерминированный seed сохраняется |
| streak.{n,best,lastDay}, freezes, shields, freezeUsedDay, boostUntil | obj | `streaks`-агрегаты + `metadata` | глобальная серия; заморожки как сущности `streakFreezes` |
| ach{id:ts} | map | `userAchievements` | code=id, unlockedAt=ts |
| goals[] | arr | `goals` | status: done→completed; добавить paused/cancelled=нет; history=[] |
| habits[].{history} | arr | `habits` + `habitLogs` | каждая отметка → HabitLog{localDate,status:completed}; frequency=daily |
| days[d].{done,xp,missed,crash,mood} | map | агрегаты + `metadata.dayFlags` | crash→flag missed_day (событие miss_day) |
| days[d].notes[] | arr | `journalEntries` | localDate=dateStr(d), mediaIds=[] |
| days[d].log[] | arr | `progressEvents` | idempotencyKey=`legacy:{d}:{i}:{hash(n)}` |
| days[d].photos | count | `media` (фактические blobs) + счётчик | сверка количества с media |
| asset.{value,peak,series,feed,lastProcessed,started,crashedEver} | obj | `indexSeries` (часть Progress Engine) | algorithmVersion=1; feed→события index_delta |
| counters.* | obj | `metadata.legacyCounters` | фокус-минуты → агрегат pomodoro |
| pomo.{mode,dur,left,running,endAt} | obj | `pomodoroSessions`(нет истории) + `metadata.timer` | история начнётся с нуля |
| pro{id,sku,name,issued} | obj | `licenses` | licenseId=id, issuedAt=ISO(issued), customerReference=name |
| meta.{deviceId,deviceName,devices,lastSync,appVersion,updatedAt} | obj | `metadata` + `syncQueue`(пусто) | — |
| security.{tampered,pinEver,incidents} | obj | `metadata.security` | — |
| deleted{id:ts} | map | tombstone-поля соответствующих таблиц | — |
| reminder, mirrorDismissedDay, lastLogin, loginStreak, created, demo, onboarded | scalar | `settings` / `profiles` | demo→profile.isDemo |

## 3. Экраны → features (ТЗ §5)

| LEGACY экран/оверлей | V1.0 feature | Примечание |
|---|---|---|
| today (hero, кампания, квест дня, вызовы, фокус, категории) | features/dashboard | кампания и donate — контент-блоки, не домен |
| category (каталог заданий, таймеры) | features/quests | системные квест-шаблоны |
| assets (индекс, лента, how) | features/analytics (free) | — |
| insights (addon) | features/analytics (pro) | Pro-гейт |
| calendar + day-drawer | features/calendar + features/journal | — |
| goals + habits tab | features/goals + features/habits | — |
| profile (статы, ачивки, магазин, настройки) | features/settings + achievements UI | магазин → domain/progress правила |
| sync | features/settings (backup) + infrastructure/sync | — |
| onboarding (3 шага, pledge, demo) | features/onboarding | demo → Profile.isDemo |
| lock-overlay, pin-модалки | infrastructure/security (pin-lock) | — |
| pro-модалка | features/license | — |
| cmdk, тосты, undo | shared/components | — |

## 4. Логика → слои

| LEGACY функция (файл) | Слой V1.0 | Требование ТЗ |
|---|---|---|
| xpReq/levelLoop/rankName (progression) | domain/progress | формула версионируется, не дублируется |
| assetAdd/assetDrop/processDays/getSeries (assets) | domain/progress (Index Engine) | algorithmVersion, детерминизм, документирован |
| validateStreak/bumpStreak/catStreak (streaks) | domain/streaks | расписание, пояса, пересчёт после отмены |
| todayTasks/accept/complete/fail/expire/reroll (tasks) | domain/quest + application/use-cases | CompleteQuest и т.п. |
| goals CRUD/progress/bulk (goals) | domain/goal + use-cases | история изменений |
| habits CRUD/toggle (habits) | domain/habit | HabitLog-события |
| checkAch/ACH (achievements) | domain/achievement | без дубликатов |
| mergeState/makeSyncCode/parseSyncCode (sync) | infrastructure/sync (SyncAdapter) | **заменить max-слияние на union событий по idempotencyKey** |
| makeEnvelope/verifyEnv/backup* (storage/backup) | infrastructure/backup | превью/режимы/отчёт (VQ-013) |
| sanitize/strip/safeAssign (sanitize) | shared/validation → Zod-схемы (VQ-003) | — |
| verifyLicense/ECDSA (licensing) | infrastructure/licensing | + поле версии формата, строгий SKU |
| processImage/photoPut (photos) | infrastructure/media (MediaService) | факт-чек MIME, без SVG; Share Target только через него |
| pomo tick/toggle (focus) | domain/pomodoro? → features/pomodoro + sessions | история сессий |
| i18n L/tx, esc, dates (i18n/validation/time) | shared/utils | — |
| render/screens/modals (ui) | presentation | без бизнес-правил |

## 5. Механики вне ТЗ: решение по каждой (§34)

| Механика | Решение |
|---|---|
| Кампания/лестница цен, donate-модал | ПЕРЕНЕСТИ как контент-блоки presentation (Supporter из ТЗ §24 не противоречит) |
| Зеркало честности, snow/fx, конфетти | ПЕРЕНЕСТИ (бренд, UI-слой) |
| Магазин: freeze/shield/boost за монеты | ПЕРЕНЕСТИ как доменные правила Progress Engine (события grant/spend) |
| Демо-история (seedDemo) | ПЕРЕНЕСТИ как создание demo-профиля (§6 требует именно это) |
| loginStreak/бонус за вход | ПЕРЕНЕСТИ как событие login_bonus |
| VQPRO1 legacy-коды | НЕ ПЕРЕНОСИТЬ: после ротации ключей невалидны; приём только VQPRO2 |

## 6. Реестр разрывов (G-xxx → пакет)

| ID | Разрыв | ТЗ | Пакет |
|---|---|---|---|
| G-01 | Нет слоя application/use-cases | §4.2 | VQ-002/003 |
| G-02 | Нет мультипрофильности | §6 | VQ-006 |
| G-03 | Нет пользовательских Tasks (приоритет/дедлайн/повторы/отмена) | §7 | VQ-007 |
| G-04 | Habits: нет расписаний и skip/missed | §8, §13 | VQ-007 |
| G-05 | Категории пользовательские + безопасное удаление | §9 | VQ-007 |
| G-06 | Quests: шаги, шаблоны, однократность награды | §10 | VQ-008 |
| G-07 | Goals: paused/cancelled + история | §11 | VQ-008 |
| G-08 | Progress Engine событийный + idempotency + отмены | §12 | VQ-009 |
| G-09 | Index: версия алгоритма + документация факторов | §12 | VQ-009/012 |
| G-10 | Media: факт-чек MIME, запрет SVG, лимиты; Share Target через MediaService | §15 | VQ-014 (крит-4) |
| G-11 | weekStartson/timezone в календаре и отчётах | §16, §18 | VQ-010/012 |
| G-12 | Pomodoro-сессии с историей | §17 | VQ-011 |
| G-13 | Dexie-слой, 17 таблиц, индексы | §19 | VQ-004 |
| G-14 | Import: превью, режимы, отчёт, транзакция | §20 | VQ-013 |
| G-15 | Merge без Math.max; union событий; конфликты | §21 | VQ-013 |
| G-16 | License payload: версия формата, строгий SKU | §23 | VQ-015 |
| G-17 | Light-тема | §26 | VQ-002 (styles) |
| G-18 | E2E-сценарии ТЗ + Playwright | §27 | VQ-017 |
| G-19 | Legal-контур (Policy/Terms/возврат/провайдер) | §29 | VQ-016 |
| G-20 | CI GitHub Actions | §31 | VQ-002 |
| G-21 | Стек: Vite/Dexie/Zod/Vitest | §3 | VQ-002/003/004 |
| G-22 | Порционная загрузка истории | §28 | VQ-010/012 |

## 7. Стратегия миграции (черновик к VQ-005)

1. Чтение конверта v4 → verifySig → sanitize (Zod после VQ-003).
2. Создание профиля legacy + settings.
3. Синтез progressEvents из days[].log и feed (idempotencyKey детерминированный).
4. Пересчёт level/xp/coins ТОЛЬКО из событий; сверка с legacy-числами (допуск ±0).
5. Развёртывание habitLogs, journalEntries, media-перенос из IDB.
6. Tombstones → мягкие удаления.
7. Бэкап исходного конверта в `metadata.backups` ДО записи (ТЗ §19).
8. Проверка целостности после: суммы событий = числа отчёта миграции.
9. Тест на реальных резервных копиях (tools/last-license + экспорт-файлы пользователей-беты).

## 8. Критерии приёмки VQ-001

- [ ] Каждая строка таблицы §2 подтверждена чтением кода (а не памяти).
- [ ] Каждая механика §5 имеет решение и владельца пакета.
- [ ] Реестр §6 согласован: ни один разрыв не остался без пакета.
- [ ] Документ принят как базовый для VQ-002…VQ-005.