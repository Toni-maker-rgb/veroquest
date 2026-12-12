export type ImageMime = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
export type EntryLinkType = 'goal' | 'task' | 'quest';

export interface EntryLink { entityType: EntryLinkType; entityId: string }

export interface JournalEntry {
  id: string;
  profileId: string;
  title?: string;
  text: string;
  localDate: string;
  createdAt: string;
  updatedAt: string;
  mediaIds: string[];
  links: EntryLink[];
  archivedAt?: string;
}

export interface JournalDraft {
  title?: string;
  text: string;
  localDate: string;
  mediaIds?: string[];
  links?: EntryLink[];
}

export interface JournalPatch { title?: string; text?: string; localDate?: string }

export interface MediaMeta {
  id: string;
  profileId: string;
  mimeType: ImageMime;
  size: number;
  createdAt: string;
  fileName?: string;
}

export interface MediaTotals { count: number; bytes: number }

export type MediaRejection = 'empty' | 'too-large' | 'mime-not-allowed' | 'mime-mismatch' | 'quota';

export interface MediaUploadInput { declaredMime: string; size: number; bytes: Uint8Array }
