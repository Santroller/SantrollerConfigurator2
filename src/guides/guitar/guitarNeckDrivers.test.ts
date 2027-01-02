import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeviceConfig } from '@/components/Devices/deviceRegistry';
import { proto } from '@/components/SettingsContext/config';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});

const { DeviceStatus, initialConfig, useConfigStore } =
  await import('@/components/SettingsContext/SettingsContext');
const {
  configureGh5Neck,
  configureMpr121Slider,
  configureRbMatrixFrets,
  GUITAR_TARGETS,
  isGh5NeckConfigured,
  isMpr121Configured,
  isRbMatrixConfigured,
  isTargetPressed,
} = await import('./guitarMappingUtils');

const T = GUITAR_TARGETS;
const BUTTONS = [
  T.FRET_GREEN,
  T.FRET_RED,
  T.FRET_YELLOW,
  T.FRET_BLUE,
  T.FRET_ORANGE,
  T.TAP_GREEN,
  T.TAP_RED,
  T.TAP_YELLOW,
  T.TAP_BLUE,
  T.TAP_ORANGE,
];
const state = () => useConfigStore.getState();
const mappings = () => state().config.profiles![0].mappings!;

// A guitar profile with a neck or touch board that was added without mapping anything to it
function withDevice(kind: 'gh5Neck' | 'mpr121' | 'matrix', existing: proto.IMapping[]) {
  useConfigStore.setState({
    ...initialConfig,
    currentProfile: 0,
    config: {
      ...initialConfig.config,
      profiles: [
        {
          opts: { uid: 1, name: '', deviceToEmulate: proto.SubType.GuitarHeroGuitar },
          assignments: [],
          leds: [],
          mappings: existing,
        } as unknown as proto.IProfile,
      ],
    },
    deviceStatus: { 3: new DeviceStatus('3', kind, createDeviceConfig(kind, 3)) },
  });
}

const onPin = (id: number, pin: number): proto.IMapping => ({
  mapping: { ghButton: id },
  input: { gpio: { pin, pinMode: proto.PinMode.PullUp, analog: false } },
});

beforeEach(() => {
  useConfigStore.setState({ saveConfig: async () => false as const });
});
afterEach(() => useConfigStore.setState({ ...initialConfig }));

describe.each([
  ['nothing mapped', []],
  ['frets on pins', BUTTONS.map(({ id }, i) => onPin(id, i < 5 ? i + 2 : -1))],
])('a neck that is already there, with %s', (_, existing) => {
  it('is not set up until the profile reads it, and then lights up', () => {
    withDevice('gh5Neck', existing);
    expect(isGh5NeckConfigured(state())).toBe(false);

    configureGh5Neck();

    expect(isGh5NeckConfigured(state())).toBe(true);
    expect(Object.keys(state().deviceStatus)).toEqual(['3']);
    expect(mappings()).toHaveLength(BUTTONS.length);
    expect(mappings().every((m) => m.input?.gh5Neck?.deviceid === 3)).toBe(true);
    BUTTONS.forEach((target, i) => {
      expect(isTargetPressed(state(), target)).toBe(false);
      useConfigStore.setState((s) => {
        s.mappingStatus[0][i].state = 65535;
      });
      expect(isTargetPressed(state(), target)).toBe(true);
    });
  });
});

it('keeps the settings of frets already on the neck', () => {
  const green: proto.IMapping = {
    mapping: { ghButton: T.FRET_GREEN.id },
    input: { gh5Neck: { deviceid: 3, button: proto.Gh5NeckButtonType.Gh5Green } },
    debounce: 7,
  };
  withDevice('gh5Neck', [green]);
  configureGh5Neck();
  expect(mappings()).toHaveLength(BUTTONS.length);
  expect(mappings()[0]).toMatchObject({ debounce: 7 });
});

it('does the same for a touch board that is already there', () => {
  withDevice('mpr121', []);
  expect(isMpr121Configured(state())).toBe(false);
  configureMpr121Slider();
  expect(isMpr121Configured(state())).toBe(true);
});

it('does the same for a matrix that is already there', () => {
  withDevice('matrix', []);
  expect(isRbMatrixConfigured(state())).toBe(false);
  configureRbMatrixFrets();
  expect(isRbMatrixConfigured(state())).toBe(true);
});
