import { proto } from '@/components/SettingsContext/config';

// Standby lighting is only used once no other profile matched, and the global profile is added to the
// others rather than matched itself. Neither has rules or output of its own like the others do, so they're
// kept below them all (standby lighting first)
export function isPinnedProfile(profile: proto.IProfile | null | undefined): boolean {
  return !!(profile?.opts?.standbyLighting || profile?.opts?.globalProfile);
}

// Other profiles go in above standby lighting and the global profile
export function profileInsertIndex(profiles: proto.IProfile[] | null | undefined): number {
  const pinnedIdx = profiles?.findIndex(isPinnedProfile) ?? -1;
  return pinnedIdx === -1 ? (profiles?.length ?? 0) : pinnedIdx;
}
