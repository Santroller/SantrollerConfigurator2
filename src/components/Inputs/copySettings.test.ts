import { describe, expect, it } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import {
  copyableGroups,
  copySettings,
  copySettingsInProfile,
  settingGroups,
  similarInputs,
} from './copySettings';

const DRUMS = proto.SubType.RockBandDrums;
const GUITAR = proto.SubType.RockBandGuitar;
const analog = (pin: number): proto.IInput => ({
  gpio: { pin, analog: true, pinMode: proto.PinMode.Floating },
});
const digital = (pin: number): proto.IInput => ({
  gpio: { pin, analog: false, pinMode: proto.PinMode.PullUp },
});
const pad = (axis: proto.RockBandDrumsAxisType, pin: number): proto.IMapping => ({
  mapping: { rbDrumAxis: axis },
  input: analog(pin),
  min: pin,
  max: 60000 + pin,
  center: 0,
  deadzone: 0,
  peakBased: true,
  debounce: 30,
});
const button = (gamepadButton: proto.GamepadButtonType, input = digital(2)): proto.IMapping => ({
  mapping: { gamepadButton },
  input,
});
const RED = pad(proto.RockBandDrumsAxisType.RockBandDrums_RedPad, 26);
const YELLOW = pad(proto.RockBandDrumsAxisType.RockBandDrums_YellowPad, 27);
const START = button(proto.GamepadButtonType.Gamepad_Start);

const profile = (
  deviceToEmulate: proto.SubType,
  mappings: proto.IMapping[],
  opts: Partial<proto.IProfileOpts> = {}
): proto.IProfile => ({
  opts: {
    uid: 1,
    name: 'Test',
    faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
    deviceToEmulate,
    ...opts,
  },
  mappings,
});

describe('copying settings between inputs', () => {
  it('copies just the debounce to other pads, replacing the older millisecond one', () => {
    const from = {
      ...RED,
      debounce: undefined,
      debounce100us: 155,
      debounceMode: proto.DebounceMode.DebounceImpulse,
    };
    const next = copySettings(from, YELLOW, DRUMS, ['debounce']);
    expect(next).toEqual({
      ...YELLOW,
      debounce: undefined,
      debounce100us: 155,
      debounceMode: proto.DebounceMode.DebounceImpulse,
    });
  });

  it('copies calibration only between inputs calibrated the same way', () => {
    expect(copyableGroups(RED, YELLOW, DRUMS)).toEqual(['debounce', 'calibration', 'filter']);
    expect(copySettings(RED, YELLOW, DRUMS, ['calibration'])).toMatchObject({
      min: 26,
      max: 60026,
    });
    const stick = {
      ...RED,
      mapping: { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
    };
    expect(copyableGroups(RED, stick, DRUMS)).not.toContain('calibration');
    expect(copySettings(RED, stick, DRUMS, ['calibration'])).toBe(stick);
  });

  it('copies a trigger point and leaves the pin alone', () => {
    const from = button(proto.GamepadButtonType.Gamepad_A, {
      ...analog(26),
      digitalTrigger: proto.AnalogToDigitalTriggerType.JoyHigh,
      digitalTriggerValue: 40000,
    });
    const to = button(proto.GamepadButtonType.Gamepad_B, analog(27));
    const next = copySettings(from, to, GUITAR, ['trigger', 'rapidTrigger']);
    expect(next.input).toMatchObject({ gpio: { pin: 27 }, digitalTriggerValue: 40000 });
    // A switch has nothing to trigger from
    expect(copyableGroups(from, START, GUITAR)).toEqual(['debounce']);
  });

  it('gives rapid trigger a range when there is none', () => {
    const from = {
      ...button(proto.GamepadButtonType.Gamepad_A, analog(26)),
      rapidTrigger: { downSensitivity: 1, upSensitivity: 2 },
    };
    const to = button(proto.GamepadButtonType.Gamepad_B, analog(27));
    expect(copySettings(from, to, GUITAR, ['rapidTrigger'])).toMatchObject({
      rapidTrigger: { downSensitivity: 1, upSensitivity: 2 },
      min: 0,
      max: 65535,
    });
  });

  it('leaves the filters only axes have off buttons', () => {
    const from = { ...RED, filter: { lowPassCutoff: 50, zpdWindow: 1000 } };
    const to = button(proto.GamepadButtonType.Gamepad_B, analog(27));
    expect(copySettings(from, to, DRUMS, ['filter']).filter).toEqual({ lowPassCutoff: 50 });
  });

  it('keeps the settings a CRKD kit stores itself to other CRKD pads', () => {
    const crkd = (axis: proto.CrkdDrumAxisType): proto.IMapping => ({
      ...RED,
      input: { crkdDrum: { deviceid: 1, axis } },
    });
    const red = crkd(proto.CrkdDrumAxisType.CrkdRedPad);
    expect(settingGroups(red, DRUMS)).toEqual(['crkdDebounce', 'crkdHoldTick', 'crkdRange']);
    expect(copyableGroups(red, crkd(proto.CrkdDrumAxisType.CrkdBluePad), DRUMS)).toHaveLength(3);
    expect(copyableGroups(red, YELLOW, DRUMS)).toEqual([]);
  });

  it('tells pads from buttons', () => {
    expect(similarInputs(RED, YELLOW)).toBe(true);
    expect(similarInputs(RED, START)).toBe(false);
    const kick = {
      ...START,
      mapping: { rbDrumButton: proto.RockBandDrumsButtonType.RockBandDrums_Kick1Pedal },
    };
    expect(similarInputs(RED, kick)).toBe(true);
  });

  it('only changes the inputs picked', () => {
    const before = profile(DRUMS, [{ ...RED, debounce: 5 }, YELLOW, START]);
    const after = copySettingsInProfile(before, 0, [1], ['debounce']);
    expect(after.mappings?.map((mapping) => mapping.debounce)).toEqual([5, 5, undefined]);
    expect(after.mappings?.[2]).toBe(START);
  });

  it('keeps both strums the same when they share a debounce', () => {
    const fret = { ...START, debounce100us: 12 };
    const strums = [
      button(proto.GamepadButtonType.Gamepad_DpadUp),
      button(proto.GamepadButtonType.Gamepad_DpadDown),
    ];
    const copy = (combinedStrumDebounce: boolean) =>
      copySettingsInProfile(
        profile(GUITAR, [fret, ...strums], { combinedStrumDebounce }),
        0,
        [1],
        ['debounce']
      ).mappings!.map((mapping) => mapping.debounce100us);
    expect(copy(true)).toEqual([12, 12, 12]);
    expect(copy(false)).toEqual([12, 12, undefined]);
  });
});
