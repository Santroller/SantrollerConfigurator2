import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proto } from '@/components/SettingsContext/config';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});

await import('@/i18n/config');
const { initialConfig, useConfigStore } =
  await import('@/components/SettingsContext/SettingsContext');
const { skipGuide } = await import('./skipGuide');
const { needsProfile } = await import('./buildProfile');
const { MAIN_BUILDS } = await import('./builds');
const { hostDeviceGroups } = await import('../finish/hostDevicesSetup');
const { getDevicePins } = await import('@/components/Devices/deviceRegistry');

const state = () => useConfigStore.getState();
const devices = () => Object.values(state().deviceStatus);

describe('skipping a build guide', () => {
  beforeEach(() =>
    useConfigStore.setState({
      ...initialConfig,
      connected: true,
      config: proto.Config.create({ profiles: [] }),
      deviceStatus: {},
      saveConfig: () => Promise.resolve(false),
    })
  );
  afterEach(() => useConfigStore.setState({ ...initialConfig }));

  it.each(MAIN_BUILDS.filter(needsProfile))('makes a mapped profile for %s', (build) => {
    expect(skipGuide(build)).toBe(true);
    const profiles = state().config.profiles!;
    expect(profiles).toHaveLength(1);
    expect(state().currentProfile).toBe(0);
    expect(profiles[0].opts?.deviceToEmulate).not.toBe(proto.SubType.Gamepad);
    expect(profiles[0].mappings!.length).toBeGreaterThan(4);
    // Everything is on a pin of its own. The platters share a bus, so they count once.
    const own = devices().filter(({ device }) => device.djhTurntable?.left !== false);
    const pins = [
      ...own.flatMap(({ device }) => getDevicePins(device)),
      ...profiles[0].mappings!.flatMap(({ input }) => (input?.gpio ? [input.gpio.pin!] : [])),
    ];
    expect(pins.length).toBeGreaterThan(0);
    expect(pins.filter((pin) => pin < 0)).toEqual([]);
    expect(new Set(pins).size).toBe(pins.length);
  });

  it.each(MAIN_BUILDS.filter((build) => !needsProfile(build)))(
    'turns on what %s needs, leaving its controllers to be picked',
    (build) => {
      expect(skipGuide(build)).toBe(false);
      expect(state().config.profiles).toHaveLength(0);
      const groups = hostDeviceGroups(devices().map(({ type }) => type));
      expect(groups.length).toBeGreaterThan(1);
    }
  );
});
