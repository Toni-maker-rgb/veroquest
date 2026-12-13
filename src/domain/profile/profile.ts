import type {
  DemoResetPlan, Owned, Profile, ProfileDeletionPlan, ProfileDraft, ProfilePatch, ProfileSettings
} from './types';
import { localDateInZone } from '../../shared/utils/time';

export const DEFAULT_SETTINGS: ProfileSettings = {
  language: 'ru', theme: 'dark', weekStartsOn: 1, timezone: 'UTC'
};
const NAME_MAX = 40;

export function validateSettings(s: ProfileSettings, nowISO: string): ProfileSettings {
  if (s.language !== 'ru' && s.language !== 'en') throw new Error('language must be ru|en');
  if (s.theme !== 'dark' && s.theme !== 'oled' && s.theme !== 'light') throw new Error('theme must be dark|oled|light');
  if (s.weekStartsOn !== 0 && s.weekStartsOn !== 1) throw new Error('weekStartsOn must be 0|1');
  localDateInZone(nowISO, s.timezone);
  return { ...s };
}

function mergeSettings(base: ProfileSettings, patch: Partial<ProfileSettings> | undefined, nowISO: string): ProfileSettings {
  return validateSettings({ ...base, ...patch }, nowISO);
}

function cleanName(name: string): string {
  const n = name.trim();
  if (!n) throw new Error('Profile name is required');
  if (n.length > NAME_MAX) throw new Error('Profile name too long');
  return n;
}

export function createProfile(id: string, draft: ProfileDraft, nowISO: string): Profile {
  return {
    id,
    name: cleanName(draft.name),
    createdAt: nowISO,
    updatedAt: nowISO,
    isDemo: false,
    settings: mergeSettings(DEFAULT_SETTINGS, draft.settings, nowISO)
  };
}

export function createDemoProfile(id: string, nowISO: string): Profile {
  return { ...createProfile(id, { name: 'Demo' }, nowISO), isDemo: true };
}

export function updateProfile(profile: Profile, patch: ProfilePatch, nowISO: string): { profile: Profile; changed: boolean } {
  if (profile.archivedAt) return { profile, changed: false };
  const name = patch.name !== undefined ? cleanName(patch.name) : profile.name;
  const settings = mergeSettings(profile.settings, patch.settings, nowISO);
  const changed = name !== profile.name || JSON.stringify(settings) !== JSON.stringify(profile.settings);
  if (!changed) return { profile, changed: false };
  return { profile: { ...profile, name, settings, updatedAt: nowISO }, changed: true };
}

export function archiveProfile(profile: Profile, nowISO: string): { profile: Profile; changed: boolean } {
  if (profile.archivedAt) return { profile, changed: false };
  return { profile: { ...profile, archivedAt: nowISO, updatedAt: nowISO }, changed: true };
}

export function restoreProfile(profile: Profile, nowISO: string): { profile: Profile; changed: boolean } {
  if (!profile.archivedAt) return { profile, changed: false };
  const next: Profile = { ...profile, updatedAt: nowISO };
  delete next.archivedAt;
  return { profile: next, changed: true };
}

export function selectActiveProfile(
  profiles: Profile[], activeId: string, targetId: string
): { activeId: string; changed: boolean } {
  if (targetId === activeId) return { activeId, changed: false };
  const t = profiles.find((p) => p.id === targetId);
  if (!t) throw new Error('Unknown profile');
  if (t.archivedAt) throw new Error('Cannot switch to an archived profile');
  return { activeId: targetId, changed: true };
}

export function planProfileDeletion(
  profiles: Profile[], activeId: string, targetId: string, confirmed: boolean
): ProfileDeletionPlan {
  if (!confirmed) throw new Error('Explicit confirmation required to delete a profile');
  const t = profiles.find((p) => p.id === targetId);
  if (!t) throw new Error('Unknown profile');
  const switchable = profiles.filter((p) => p.id !== targetId && !p.archivedAt);
  if (targetId === activeId && switchable.length > 0) {
    throw new Error('Switch to another profile before deleting the active one');
  }
  return { profileId: targetId, exportRecommended: true, purgeEntitiesOfProfile: targetId };
}

export function planDemoReset(profile: Profile): DemoResetPlan {
  if (!profile.isDemo) throw new Error('Only demo profiles can be reset');
  return { profileId: profile.id, purgeEntitiesOfProfile: profile.id, reseedDemo: true };
}

export function scopeToProfile<T extends Owned>(items: T[], profileId: string): T[] {
  return items.filter((i) => i.profileId === profileId);
}

export function listProfiles(profiles: Profile[]): Profile[] {
  return [...profiles].sort((a, b) => {
    const aa = a.archivedAt ? 1 : 0;
    const bb = b.archivedAt ? 1 : 0;
    if (aa !== bb) return aa - bb;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
    return a.id < b.id ? -1 : 1;
  });
}
