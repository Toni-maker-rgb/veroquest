export type ProfileLanguage = 'ru' | 'en';
export type ProfileTheme = 'dark' | 'oled' | 'light';
export type WeekStart = 0 | 1;

export interface ProfileSettings {
  language: ProfileLanguage;
  theme: ProfileTheme;
  weekStartsOn: WeekStart;
  timezone: string;
}

export interface Profile {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
  archivedAt?: string;
  settings: ProfileSettings;
}

export interface ProfileDraft { name: string; settings?: Partial<ProfileSettings> }
export interface ProfilePatch { name?: string; settings?: Partial<ProfileSettings> }

export interface ProfileDeletionPlan {
  profileId: string;
  exportRecommended: boolean;
  purgeEntitiesOfProfile: string;
}

export interface DemoResetPlan {
  profileId: string;
  purgeEntitiesOfProfile: string;
  reseedDemo: boolean;
}

export interface Owned { profileId: string }
