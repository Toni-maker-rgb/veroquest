// VQ-004 · Транзакционный хелпер (ТЗ §19, §20.10 — транзакционная запись).
import { getDb, type VeroquestDatabase } from '../database/db';
import type { Repositories } from '../repositories/repositories';
import { createRepositories } from '../repositories/repositories';

/**
 * Выполняет группу записей в одной IndexedDB-транзакции Dexie.
 * Ошибка любой операции откатывает всю группу; база НЕ удаляется (ТЗ §25).
 */
export async function withTransaction<T>(
  tables: readonly string[],
  fn: (repos: Repositories) => Promise<T>,
  db: VeroquestDatabase = getDb()
): Promise<T> {
  return db.transaction('rw', tables.map((t) => db.table(t)), () => fn(createRepositories(db)));
}

export async function withReadonly<T>(
  tables: readonly string[],
  fn: (repos: Repositories) => Promise<T>,
  db: VeroquestDatabase = getDb()
): Promise<T> {
  return db.transaction('r', tables.map((t) => db.table(t)), () => fn(createRepositories(db)));
}
