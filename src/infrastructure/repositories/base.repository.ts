import type { Table } from 'dexie';

export abstract class BaseRepository<TDomain> {
  constructor(protected readonly table: Table<TDomain, string>) {}

  async getById(id: string): Promise<TDomain | undefined> {
    return this.table.get(id);
  }

  async getAll(): Promise<TDomain[]> {
    return this.table.toArray();
  }

  async add(entity: TDomain): Promise<string> {
    return this.table.add(entity);
  }

  async update(entity: TDomain): Promise<void> {
    await this.table.put(entity);
  }

  async delete(id: string): Promise<void> {
    await this.table.delete(id);
  }

  async exists(id: string): Promise<boolean> {
    const entity = await this.table.get(id);
    return entity !== undefined;
  }
}