import { AvatarKey, ProfileState } from './types';

const STORAGE_KEY = 'bluff3d_profile_v1';

export const AVAILABLE_AVATARS: { key: AvatarKey; label: string }[] = [
  { key: 'ace', label: 'Ace' },
  { key: 'maria', label: 'Maria' },
  { key: 'richard', label: 'Richard' },
  { key: 'justin', label: 'Justin' },
  { key: 'zara', label: 'Zara' },
  { key: 'leo', label: 'Leo' },
  { key: 'ruby', label: 'Ruby' },
  { key: 'captain', label: 'Captain' },
];

export function getDefaultProfile(): ProfileState {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return {
    id: `local-${randomSuffix}`,
    username: `Player${randomSuffix}`,
    avatarKey: 'ace',
    coins: 1200,
    diamonds: 35,
    trophies: 120,
    wins: 0,
    matchesPlayed: 0,
    bluffsSurvivedTotal: 0,
    bluffsCaughtTotal: 0,
    likedPlayerIds: [],
    friendNames: ['Maria', 'Richard'],
    soundEnabled: true,
  };
}

export function loadProfile(): ProfileState {
  if (typeof window === 'undefined') return getDefaultProfile();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<ProfileState>;
    return {
      ...getDefaultProfile(),
      ...parsed,
    };
  } catch {
    return getDefaultProfile();
  }
}

export function saveProfile(profile: ProfileState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function getTrophyTier(trophies: number): { name: string; progress: number; next: number } {
  if (trophies < 200) return { name: 'Bronze', progress: trophies / 200, next: 200 };
  if (trophies < 500) return { name: 'Silver', progress: (trophies - 200) / 300, next: 500 };
  if (trophies < 1000) return { name: 'Gold', progress: (trophies - 500) / 500, next: 1000 };
  return { name: 'Royal', progress: Math.min(1, (trophies - 1000) / 1000), next: 2000 };
}
