import { describe, expect, it } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import { isPinnedProfile, profileInsertIndex } from '@/components/SettingsContext/pinnedProfiles';

const profile = (opts: Partial<proto.IProfileOpts> = {}): proto.IProfile =>
  ({
    opts: { uid: 1, name: 'P', ...opts },
    assignments: [],
    mappings: [],
    leds: [],
  }) as proto.IProfile;

describe('pinned profiles', () => {
  it('pins standby lighting and the global profile', () => {
    expect(isPinnedProfile(profile())).toBe(false);
    expect(isPinnedProfile(profile({ standbyLighting: true }))).toBe(true);
    expect(isPinnedProfile(profile({ globalProfile: true }))).toBe(true);
    expect(isPinnedProfile(undefined)).toBe(false);
  });

  it('puts new profiles above the global profile', () => {
    expect(profileInsertIndex([profile(), profile({ globalProfile: true })])).toBe(1);
    expect(
      profileInsertIndex([
        profile(),
        profile(),
        profile({ standbyLighting: true }),
        profile({ globalProfile: true }),
      ])
    ).toBe(2);
    expect(profileInsertIndex([profile()])).toBe(1);
  });
});
