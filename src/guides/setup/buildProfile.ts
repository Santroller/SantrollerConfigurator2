import i18next from 'i18next';
import { proto } from '@/components/SettingsContext/config';
import { isPinnedProfile } from '@/components/SettingsContext/pinnedProfiles';
import { truncateProfileName } from '@/components/SettingsContext/profileName';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { isPluggedIn } from '../guitar/guitarMappingUtils';
import { BUILDS, SetupBuild } from './setupPath';

// What a build's profile emulates to begin with, so a guitar or drum build isn't left as a gamepad
// when its guide never gets to set the type
function buildSubType(build: SetupBuild): proto.SubType | undefined {
  if (build === 'dj-turntable') {
    return proto.SubType.DjHeroTurntable;
  }
  switch (BUILDS[build]?.instrument) {
    case 'guitar':
      return build === 'direct-rb-guitar'
        ? proto.SubType.RockBandGuitar
        : proto.SubType.GuitarHeroGuitar;
    case 'drums':
      return proto.SubType.GuitarHeroDrums;
    default:
      return undefined;
  }
}

// Adds a profile for a build, named after it. A build that only uses the board's own pins claims
// them, as Add profile does for a direct-wired controller.
export function addBuildProfile(build: SetupBuild) {
  const store = useConfigStore.getState();
  store.addProfile();
  const { config, currentProfile } = useConfigStore.getState();
  const profile = config.profiles?.[currentProfile];
  if (!profile) {
    return;
  }
  const rule = profile.assignments?.[0]?.assignments ?? [];
  const subType = buildSubType(build);
  store.updateProfile(
    {
      ...profile,
      opts: {
        ...profile.opts,
        ...(subType != null && { deviceToEmulate: subType }),
        name: truncateProfileName(i18next.t(`guides.setup.build.names.${build}`)),
        // the build guide sets it up
        setUp: true,
      },
      assignments: BUILDS[build]?.wired
        ? [{ assignments: [...rule, { localInputs: {} }] }]
        : profile.assignments,
    },
    currentProfile
  );
}

// What a build's guide can set up, as the drum guides work with either kind of kit
function fits(build: SetupBuild, profile: proto.IProfile): boolean {
  const type = profile.opts?.deviceToEmulate;
  const sameType =
    type === buildSubType(build) ||
    (BUILDS[build]?.instrument === 'drums' && type === proto.SubType.RockBandDrums);
  return (
    type != null &&
    sameType &&
    !isPinnedProfile(profile) &&
    // One for a controller that's plugged in isn't the one being wired up
    !(BUILDS[build]?.wired && isPluggedIn(profile))
  );
}

// Whether a build's guide works on a profile. The USB host and adapter ones only add the driver, and
// make a profile for each kind of controller plugged in as part of the guide. MIDI DIN's sets a drum
// kit up itself.
export function needsProfile(build: SetupBuild): boolean {
  const plugIn = BUILDS[build]?.plugIn;
  return build in BUILDS && (!plugIn || plugIn === 'midi');
}

// The profile a build guide would set up, the current one if it fits, or -1 when it needs one adding
export function buildProfileIndex(
  build: SetupBuild,
  profiles: proto.IProfile[],
  currentProfile: number
): number {
  const current = profiles[currentProfile];
  return current && fits(build, current)
    ? currentProfile
    : profiles.findIndex((profile) => fits(build, profile));
}

// Makes sure there's a profile for a build guide to set up, and that it's the one being edited
export function prepareBuildProfile(build: SetupBuild, alwaysNew = false) {
  const { connected, config, currentProfile, setActiveProfile } = useConfigStore.getState();
  if (!connected || !needsProfile(build)) {
    return;
  }
  const index = alwaysNew ? -1 : buildProfileIndex(build, config.profiles ?? [], currentProfile);
  if (index === -1) {
    addBuildProfile(build);
  } else if (index !== currentProfile) {
    setActiveProfile(index.toString(), 0);
  }
}
