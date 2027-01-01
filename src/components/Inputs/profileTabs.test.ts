import { describe, expect, it } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import { pickProfileTab, profileTabs } from './profileTabs';

const profile = (opts: Partial<proto.IProfileOpts> = {}, leds: proto.ILed[] = []) =>
  ({
    opts: { deviceToEmulate: proto.SubType.Gamepad, ...opts },
    leds,
  }) as proto.IProfile;
const mic = { deviceToEmulate: proto.SubType.Microphone };

describe('profile tabs', () => {
  it.each([
    ['a normal profile', profile(), ['inputs', 'leds', 'assignments', 'settings']],
    ['standby lighting', profile({ standbyLighting: true }), ['leds', 'settings']],
    ['the global profile', profile({ globalProfile: true }), ['inputs', 'leds', 'settings']],
    ['a microphone', profile(mic), ['assignments', 'settings']],
  ])('picks the tabs for %s', (_, value, tabs) => {
    expect(profileTabs(value, false)).toEqual(tabs);
  });

  it('only shows customers what they can change', () => {
    expect(profileTabs(profile(), true)).toEqual(['inputs', 'settings']);
    expect(profileTabs(profile({}, [{} as proto.ILed]), true)).toEqual([
      'inputs',
      'leds',
      'settings',
    ]);
    expect(profileTabs(profile(mic), true)).toEqual([]);
  });

  it('falls back to the first tab when the profile does not have the one asked for', () => {
    expect(pickProfileTab(['inputs', 'leds'], 'leds')).toBe('leds');
    expect(pickProfileTab(['leds', 'settings'], 'inputs')).toBe('leds');
    expect(pickProfileTab(['inputs'], null)).toBe('inputs');
    expect(pickProfileTab([], 'inputs')).toBeUndefined();
  });
});
