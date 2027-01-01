import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import type { PinMappingTarget } from './guitarMappingUtils';

import '@/i18n/config';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
});

const { initialConfig, useConfigStore } =
  await import('@/components/SettingsContext/SettingsContext');
const {
  applyRecommendedPinout,
  canUseHomeCombo,
  getTargetPin,
  GUITAR_TARGETS,
  isHomeComboConfigured,
  removeHomeCombo,
  setHomeCombo,
  setTargetPin,
} = await import('./guitarMappingUtils');
const { wiredGpio } = await import('../wiredInputs');

const { START, SELECT, GUIDE, STRUM_UP } = GUITAR_TARGETS;
const state = () => useConfigStore.getState();
const pinOf = (target: PinMappingTarget) => getTargetPin(state(), target);
const homeMappings = () =>
  (state().config.profiles![0].mappings ?? []).filter(
    (m) => m.mapping?.gamepadButton === proto.GamepadButtonType.Gamepad_Guide
  );
const comboPins = () =>
  homeMappings()[0].input?.shortcut?.inputs?.map((input) => wiredGpio(state(), input)?.pin);

describe('Start + Select as Home', () => {
  beforeEach(() => {
    const profile: proto.IProfile = {
      opts: {
        uid: 1,
        name: 'Guitar',
        faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
        deviceToEmulate: proto.SubType.GuitarHeroGuitar,
      },
      assignments: [],
      mappings: [],
      leds: [],
    };
    useConfigStore.setState({
      ...initialConfig,
      config: proto.Config.create({ profiles: [profile] }),
      deviceStatus: {},
      guiDevices: {},
      mappingStatus: [{}],
      currentProfile: 0,
      saveConfig: () => Promise.resolve(false),
    });
  });
  afterEach(() => useConfigStore.setState({ ...initialConfig }));

  const wireBoth = () => {
    setTargetPin(START, 9);
    setTargetPin(SELECT, 10);
  };

  it('needs both buttons wired first', () => {
    setTargetPin(START, 9);
    expect(canUseHomeCombo(state())).toBe(false);
    setHomeCombo();
    expect(homeMappings()).toHaveLength(0);
    setTargetPin(SELECT, 10);
    expect(canUseHomeCombo(state())).toBe(true);
  });

  it('uses the same inputs as the buttons, which keep working', () => {
    wireBoth();
    setHomeCombo();
    expect(isHomeComboConfigured(state())).toBe(true);
    expect(comboPins()).toEqual([9, 10]);
    expect([pinOf(START), pinOf(SELECT)]).toEqual([9, 10]);
  });

  it('follows a button to a free pin, or one another input is already on', () => {
    wireBoth();
    setHomeCombo();
    setTargetPin(START, 12);
    expect(comboPins()).toEqual([12, 10]);
    setTargetPin(STRUM_UP, 7);
    setTargetPin(SELECT, 7);
    expect(comboPins()).toEqual([12, 7]);
    expect(isHomeComboConfigured(state())).toBe(true);
  });

  it('follows the default pinout', () => {
    setTargetPin(START, 20);
    setTargetPin(SELECT, 21);
    setHomeCombo();
    applyRecommendedPinout('gh');
    expect(comboPins()).toEqual([9, 10]);
    expect(isHomeComboConfigured(state())).toBe(true);
  });

  it('swaps with a button of its own, either way, leaving one Home input', () => {
    wireBoth();
    setTargetPin(GUIDE, 13);
    setHomeCombo();
    expect(homeMappings()).toHaveLength(1);
    expect(pinOf(GUIDE)).toBe(-1);
    setTargetPin(GUIDE, 13);
    expect(homeMappings()).toHaveLength(1);
    expect(isHomeComboConfigured(state())).toBe(false);
    expect([pinOf(GUIDE), pinOf(START), pinOf(SELECT)]).toEqual([13, 9, 10]);
  });

  it('can be removed, leaving the buttons alone', () => {
    wireBoth();
    setHomeCombo();
    removeHomeCombo();
    expect(isHomeComboConfigured(state())).toBe(false);
    expect([pinOf(GUIDE), pinOf(START), pinOf(SELECT)]).toEqual([-1, 9, 10]);
  });

  it('does not take a combo of other buttons for it', () => {
    wireBoth();
    setHomeCombo();
    setTargetPin(STRUM_UP, 7);
    const profile = state().config.profiles![0];
    const [start] = homeMappings()[0].input!.shortcut!.inputs!;
    const strum = profile.mappings!.at(-1)!.input!;
    state().updateProfile(
      {
        ...profile,
        mappings: profile.mappings!.map((m) =>
          m.input?.shortcut ? { ...m, input: { shortcut: { inputs: [start, strum] } } } : m
        ),
      },
      0
    );
    expect(isHomeComboConfigured(state())).toBe(false);
  });
});
