import type { EntryLink, JournalDraft, JournalEntry, JournalPatch } from '../../domain/journal/types';
import {
  addLink,
  archiveEntry,
  attachMedia,
  createEntry,
  detachMedia,
  editEntry,
  entriesBetween,
  entriesOnDate,
  removeLink
} from '../../domain/journal/journal';
import { isLocalDate } from '../../shared/utils/date';
import type { EntryActionResult, JournalRangeView, JournalServiceDeps } from './types';

export class JournalService {
  constructor(private readonly deps: JournalServiceDeps) {}

  private get db() {
    return this.deps.db;
  }

  private now(): string {
    return this.deps.nowISO();
  }

  private async loadEntry(entryId: string): Promise<JournalEntry> {
    const e = await this.db.journalEntries.get(entryId);
    if (!e) throw new Error('Unknown entry');
    return e;
  }

  private async assertProfile(profileId: string): Promise<void> {
    const p = await this.db.profiles.get(profileId);
    if (!p) throw new Error('Unknown profile');
  }

  private async assertMediaOwned(profileId: string, mediaIds: string[]): Promise<void> {
    for (const id of mediaIds) {
      const m = await this.db.media.get(id);
      if (!m) throw new Error('Unknown media: ' + id);
      if (m.profileId !== profileId) throw new Error('Media belongs to another profile');
    }
  }

  private async assertLinkOwned(profileId: string, link: EntryLink): Promise<void> {
    if (!link.entityId) throw new Error('Link entityId is required');
    let ownerId: string | undefined;
    if (link.entityType === 'task') ownerId = (await this.db.tasks.get(link.entityId))?.profileId;
    else if (link.entityType === 'goal') ownerId = (await this.db.goals.get(link.entityId))?.profileId;
    else if (link.entityType === 'quest') ownerId = (await this.db.quests.get(link.entityId))?.profileId;
    else throw new Error('Unknown link type');
    if (!ownerId) throw new Error('Unknown linked entity: ' + link.entityId);
    if (ownerId !== profileId) throw new Error('Linked entity belongs to another profile');
  }

  private async persist(entry: JournalEntry, changed: boolean): Promise<EntryActionResult> {
    if (changed) await this.db.journalEntries.put(entry);
    return { entry, changed };
  }

  async get(entryId: string): Promise<JournalEntry> {
    return this.loadEntry(entryId);
  }

  async range(profileId: string, from: string, to: string): Promise<JournalRangeView> {
    await this.assertProfile(profileId);
    if (!isLocalDate(from) || !isLocalDate(to)) throw new Error('Invalid localDate range');
    if (from > to) throw new Error('from must not be after to');
    const all = await this.db.journalEntries.where('profileId').equals(profileId).toArray();
    const entries = entriesBetween(all, profileId, from, to);
    return {
      from,
      to,
      entries,
      count: entries.length,
      withMedia: entries.filter((e) => e.mediaIds.length > 0).length,
      withLinks: entries.filter((e) => e.links.length > 0).length
    };
  }

  async onDate(profileId: string, localDate: string): Promise<JournalEntry[]> {
    await this.assertProfile(profileId);
    if (!isLocalDate(localDate)) throw new Error('Invalid localDate');
    const all = await this.db.journalEntries.where('profileId').equals(profileId).toArray();
    return entriesOnDate(all, profileId, localDate);
  }

  async search(profileId: string, query: string): Promise<JournalEntry[]> {
    await this.assertProfile(profileId);
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const all = await this.db.journalEntries.where('profileId').equals(profileId).toArray();
    return all
      .filter((e) => !e.archivedAt)
      .filter((e) => e.text.toLowerCase().includes(q) || (e.title ?? '').toLowerCase().includes(q))
      .sort((a, b) => (a.localDate < b.localDate ? 1 : a.localDate > b.localDate ? -1 : 0));
  }

  async create(profileId: string, draft: JournalDraft): Promise<JournalEntry> {
    await this.assertProfile(profileId);
    if (draft.mediaIds?.length) await this.assertMediaOwned(profileId, draft.mediaIds);
    if (draft.links?.length) {
      for (const l of draft.links) await this.assertLinkOwned(profileId, l);
    }
    const entry = createEntry(this.deps.newId(), profileId, draft, this.now());
    await this.db.journalEntries.add(entry);
    return entry;
  }

  async edit(entryId: string, patch: JournalPatch): Promise<EntryActionResult> {
    const e = await this.loadEntry(entryId);
    const r = editEntry(e, patch, this.now());
    return this.persist(r.entry, r.changed);
  }

  async archive(entryId: string): Promise<EntryActionResult> {
    const e = await this.loadEntry(entryId);
    const r = archiveEntry(e, this.now());
    return this.persist(r.entry, r.changed);
  }

  async attachMedia(entryId: string, mediaId: string): Promise<EntryActionResult> {
    const e = await this.loadEntry(entryId);
    await this.assertMediaOwned(e.profileId, [mediaId]);
    const r = attachMedia(e, mediaId, this.now());
    return this.persist(r.entry, r.changed);
  }

  async detachMedia(entryId: string, mediaId: string): Promise<EntryActionResult> {
    const e = await this.loadEntry(entryId);
    const r = detachMedia(e, mediaId, this.now());
    return this.persist(r.entry, r.changed);
  }

  async addLink(entryId: string, link: EntryLink): Promise<EntryActionResult> {
    const e = await this.loadEntry(entryId);
    await this.assertLinkOwned(e.profileId, link);
    const r = addLink(e, link, this.now());
    return this.persist(r.entry, r.changed);
  }

  async removeLink(entryId: string, link: EntryLink): Promise<EntryActionResult> {
    const e = await this.loadEntry(entryId);
    const r = removeLink(e, link, this.now());
    return this.persist(r.entry, r.changed);
  }

  async remove(entryId: string): Promise<{ removed: boolean; orphanedMediaIds: string[] }> {
    const e = await this.loadEntry(entryId);
    await this.db.journalEntries.delete(entryId);
    const remaining = await this.db.journalEntries.where('profileId').equals(e.profileId).toArray();
    const stillUsed = new Set(remaining.flatMap((x) => x.mediaIds));
    return { removed: true, orphanedMediaIds: e.mediaIds.filter((m) => !stillUsed.has(m)) };
  }

  async linkedEntries(profileId: string, link: EntryLink): Promise<JournalEntry[]> {
    await this.assertProfile(profileId);
    const all = await this.db.journalEntries.where('profileId').equals(profileId).toArray();
    return all
      .filter((e) => !e.archivedAt)
      .filter((e) => e.links.some((l) => l.entityType === link.entityType && l.entityId === link.entityId))
      .sort((a, b) => (a.localDate < b.localDate ? 1 : -1));
  }
}