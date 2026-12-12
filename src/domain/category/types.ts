export interface Category {
  id: string;
  profileId: string;
  title: string;
  icon?: string;
  color?: string;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export interface CategoryDraft { title: string; icon?: string; color?: string }
export interface CategoryPatch { title?: string; icon?: string; color?: string }

export type LinkEntityType = 'task' | 'habit' | 'goal' | 'quest';

export interface CategoryLink {
  entityType: LinkEntityType;
  entityId: string;
  categoryId?: string;
}

export type RemovalMode = 'keep-archived' | 'uncategorize';
