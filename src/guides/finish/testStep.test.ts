import i18next from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import '@/i18n/config';

import { proto } from '@/components/SettingsContext/config';
import { CODE_TO_HID } from '@/devices/keyboard';
import { isUnpicked } from '../wiredInputs';
import { describeMapping } from './testStep';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const t = i18next.t.bind(i18next);
// Only what a mapping sends matters for naming it (and whether its input is used as a button), not
// where it comes from
const named = (mapping: Omit<proto.IMapping, 'input'>, input: proto.IInput = {}) =>
  describeMapping(t, { input, ...mapping }, 4);

describe('naming inputs in the tester', () => {
  it('names instrument outputs, and says how to show them', () => {
    expect(
      named({ mapping: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Green } })
    ).toEqual({ label: 'Green Fret', kind: 'button' });
    expect(
      named({ mapping: { ghAxis: proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Whammy } })
    ).toEqual({ label: 'Whammy', kind: 'axis' });
    // Drum pads only send a short hit
    expect(
      named({ mapping: { rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_RedPad } })
    ).toMatchObject({ kind: 'hit' });
  });

  it('shows an analog input turned into a button as a button', () => {
    expect(
      named(
        { mapping: { ghAxis: proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Tilt } },
        { digitalTrigger: proto.AnalogToDigitalTriggerType.JoyHigh }
      )
    ).toMatchObject({ kind: 'button' });
  });

  it('names gamepad buttons, the d-pad included, and keys', () => {
    expect(
      named({ mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp } }).label
    ).toBe('D-pad Up');
    expect(named({ mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_Start } }).label).toBe(
      'Start Button'
    );
    expect(named({ mapping: { keycode: CODE_TO_HID.KeyD } }).label).toBe('D');
  });

  it('calls the d-pad strum on guitars that strum with it', () => {
    const up = { input: {}, mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp } };
    const { GuitarHeroGuitar, RockBandGuitar, Gamepad } = proto.SubType;
    expect(describeMapping(t, up, 0, GuitarHeroGuitar).label).toBe('Strum Up');
    expect(describeMapping(t, up, 0, RockBandGuitar).label).toBe('Strum Up');
    expect(describeMapping(t, up, 0, Gamepad).label).toBe('D-pad Up');
  });

  it('falls back to the input number', () => {
    expect(named({ mapping: {} })).toEqual({ label: 'Input #5', kind: 'button' });
  });
});

describe('inputs left out of the tester', () => {
  const gpio = (pin: number): proto.IInput => ({
    gpio: { pin, analog: false, pinMode: proto.PinMode.PullUp },
  });
  const state = {
    deviceStatus: {
      1: { device: { singleInput: { input: gpio(4) } } },
      2: { device: { singleInput: { input: gpio(-1) } } },
    },
  } as unknown as Parameters<typeof isUnpicked>[0];
  const on = (deviceid: number): proto.IInput => ({ singleInput: { deviceid } });

  it('leaves out those with no pin picked, looking through devices and combos', () => {
    expect(isUnpicked(state, gpio(-1))).toBe(true);
    expect(isUnpicked(state, on(2))).toBe(true);
    expect(isUnpicked(state, { shortcut: { inputs: [on(1), on(2)] } })).toBe(true);
    expect(isUnpicked(state, { matrix: { deviceid: 3, pin: 2, outputPin: -1 } })).toBe(true);
  });

  it('keeps those wired up, or read from something plugged in', () => {
    expect(isUnpicked(state, gpio(0))).toBe(false);
    expect(isUnpicked(state, on(1))).toBe(false);
    expect(isUnpicked(state, { shortcut: { inputs: [on(1), gpio(5)] } })).toBe(false);
    const button = proto.WiiButtonType.WiiButtonClassicA;
    expect(isUnpicked(state, { wiiButton: { deviceid: 1, button } })).toBe(false);
  });
});
