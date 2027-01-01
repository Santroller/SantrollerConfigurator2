import { proto } from '@/components/SettingsContext/config';

export const PROFILE_TABS = ['inputs', 'leds', 'assignments', 'settings'] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

/** The tabs a profile has, in order. Empty when there's nothing to change, as with a customer's microphone */
export function profileTabs(profile: proto.IProfile, simpleMode: boolean): ProfileTab[] {
  // Only lights its LEDs while no other profile is active, so it has no rules or inputs
  const standby = !!profile.opts.standbyLighting;
  // Added to every other profile, so it has no rules of its own
  const isGlobal = !!profile.opts.globalProfile;
  const mic = profile.opts.deviceToEmulate === proto.SubType.Microphone;
  const has: Record<ProfileTab, boolean> = {
    inputs: !standby && !mic,
    leds: !mic && (!simpleMode || !!profile.leds?.length),
    assignments: !simpleMode && !standby && !isGlobal,
    settings: !simpleMode || !mic,
  };
  return PROFILE_TABS.filter((tab) => has[tab]);
}

/** The tab to show for what the URL asks for, which may be one only other profiles have */
export function pickProfileTab(tabs: ProfileTab[], wanted: string | null): ProfileTab | undefined {
  return tabs.find((tab) => tab === wanted) ?? tabs[0];
}
