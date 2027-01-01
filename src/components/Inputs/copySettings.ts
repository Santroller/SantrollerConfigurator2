import { proto } from '@/components/SettingsContext/config';
import { calibratesAsTrigger } from '@/components/SettingsContext/triggerDeadzone';
import { isActionOutput } from './actionOutputs';
import { isAnalogInput, isDrumInput } from './inputRegistry';
import { withMidiVelocityFloor } from './midiVelocityFloor';

export const crkdDrumMappings: Record<proto.CrkdDrumAxisType, keyof proto.ICrkdCalibrationData> = {
  [proto.CrkdDrumAxisType.CrkdGreenPad]: 'greenPad',
  [proto.CrkdDrumAxisType.CrkdYellowPad]: 'yellowPad',
  [proto.CrkdDrumAxisType.CrkdBluePad]: 'bluePad',
  [proto.CrkdDrumAxisType.CrkdRedPad]: 'redPad',
  [proto.CrkdDrumAxisType.CrkdGreenCymbal]: 'greenCymbal',
  [proto.CrkdDrumAxisType.CrkdYellowCymbal]: 'yellowCymbal',
  [proto.CrkdDrumAxisType.CrkdBlueCymbal]: 'blueCymbal',
  [proto.CrkdDrumAxisType.CrkdKick1]: 'kick1',
  [proto.CrkdDrumAxisType.CrkdKick2]: 'kick2',
};
// Strum outputs, matching how the firmware picks out strums for combined strum debounce
export function isStrumOutput(output: proto.IOutput, subtype: proto.SubType) {
  if (
    subtype !== proto.SubType.GuitarHeroGuitar &&
    subtype !== proto.SubType.RockBandGuitar &&
    subtype !== proto.SubType.LiveGuitar
  ) {
    return false;
  }
  return (
    output.gamepadButton === proto.GamepadButtonType.Gamepad_DpadUp ||
    output.gamepadButton === proto.GamepadButtonType.Gamepad_DpadDown ||
    (subtype === proto.SubType.LiveGuitar &&
      (output.ghlButton === proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_StrumUp ||
        output.ghlButton === proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_StrumDown))
  );
}

// Gives every strum mapping in the profile the same debounce, for combined strum debounce
export function withStrumDebounce(
  profile: proto.IProfile,
  debounce100us: number,
  debounceMode: proto.DebounceMode | null | undefined
): proto.IProfile {
  const subtype = profile.opts.deviceToEmulate;
  return {
    ...profile,
    mappings: profile.mappings?.map((mapping) =>
      isStrumOutput(mapping.mapping, subtype)
        ? { ...mapping, debounce: undefined, debounce100us, debounceMode }
        : mapping
    ),
  };
}

export function mappingDebounce100us(mapping: proto.IMapping) {
  return mapping.debounce100us ?? (mapping.debounce ?? 0) * 10;
}

// The name of what an output sends, for everything that's a button or axis of a controller
export function outputEnumName(output: proto.IOutput): string | undefined {
  return (
    proto.GamepadButtonType[output.gamepadButton ?? -1] ||
    proto.GamepadAxisType[output.gamepadAxis ?? -1] ||
    proto.GuitarHeroGuitarButtonType[output.ghButton ?? -1] ||
    proto.GuitarHeroGuitarAxisType[output.ghAxis ?? -1] ||
    proto.GuitarHeroLiveGuitarButtonType[output.ghlButton ?? -1] ||
    proto.GuitarHeroLiveGuitarAxisType[output.ghlAxis ?? -1] ||
    proto.GuitarHeroDrumsAxisType[output.ghDrumAxis ?? -1] ||
    proto.RockBandGuitarButtonType[output.rbButton ?? -1] ||
    proto.RockBandGuitarAxisType[output.rbAxis ?? -1] ||
    proto.RockBandDrumsButtonType[output.rbDrumButton ?? -1] ||
    proto.RockBandDrumsAxisType[output.rbDrumAxis ?? -1] ||
    proto.ProGuitarButtonType[output.proButton ?? -1] ||
    proto.ProGuitarAxisType[output.proAxis ?? -1] ||
    proto.DJHTurntableButtonType[output.djhButton ?? -1] ||
    proto.DJHTurntableAxisType[output.djhAxis ?? -1] ||
    proto.WheelAxisType[output.wheelAxis ?? -1] ||
    proto.WheelButtonType[output.wheelButton ?? -1] ||
    proto.TabletAxisType[output.tabletAxis ?? -1] ||
    proto.TabletButtonType[output.tabletButton ?? -1] ||
    (output.proKeyMultiple != null ? 'ProKeyboard_Keys' : undefined) ||
    (output.proKeySingle != null ? 'ProKeyboard_Key' : undefined) ||
    proto.ProKeyboardAxisType[output.proKeyboardAxis ?? -1] ||
    proto.PopNMusicButtonType[output.popnButton ?? -1] ||
    proto.BeatManiaButtonType[output.bmButton ?? -1] ||
    proto.GuitarFreaksButtonType[output.gfButton ?? -1] ||
    proto.DrumManiaButtonType[output.dmButton ?? -1] ||
    proto.KeyboardManiaButtonType[output.kbmButton ?? -1] ||
    proto.ProKeyboardButtonType[output.proKeyboardButton ?? -1]
  );
}

// A keyboard mapping with no output yet shows "Keyboard key", so it still takes button sources
export function isButtonOutput(output: proto.IOutput, type: proto.SubType): boolean {
  return (
    (type === proto.SubType.KeyboardMouse && output.mouseAxis == null) ||
    output.keycode != null ||
    output.consumerKey != null ||
    !!output.keyboardPassthrough ||
    !!output.midiPassthrough ||
    isActionOutput(output) ||
    output.midiNote != null ||
    Object.entries(output).some(([k, v]) => k.endsWith('Button') && v != null)
  );
}

export function isAxisOutput(output: proto.IOutput): boolean {
  return (
    output.proKeySingle != null ||
    output.midiControl != null ||
    output.midiPitchBend != null ||
    Object.entries(output).some(([k, v]) => k.endsWith('Axis') && v)
  );
}

// Whether an input is a drum hit, going by what it sends or what it reads
function isDrum(mapping: proto.IMapping) {
  const name = outputEnumName(mapping.mapping);
  return (
    // Not a wheel's paddles
    (mapping.mapping.wheelButton == null && !!name?.includes('Pad')) ||
    !!name?.includes('Cymbal') ||
    mapping.mapping.rbDrumAxis != null ||
    mapping.mapping.rbDrumButton != null ||
    mapping.mapping.ghDrumAxis != null ||
    isDrumInput(mapping.input)
  );
}

// The settings that can be copied from one input to others, in the order they're offered
export const SETTING_GROUPS = [
  'debounce',
  'trigger',
  'rapidTrigger',
  'calibration',
  'filter',
  'pressed',
  'crkdDebounce',
  'crkdHoldTick',
  'crkdRange',
] as const;
export type SettingGroup = (typeof SETTING_GROUPS)[number];

// How an input's calibrated range is laid out, which has to be the same to copy it. Undefined when it
// isn't calibrated with one.
function calibrationKind(mapping: proto.IMapping, type: proto.SubType) {
  const output = mapping.mapping;
  if (output.midiNote != null) {
    const pressure =
      isAnalogInput(mapping.input) || !!mapping.input.usbButton || !!mapping.input.btButton;
    return output.midiNote.velocity == null && pressure ? 'velocity' : undefined;
  }
  if (
    !isAxisOutput(output) ||
    isButtonOutput(output, type) ||
    !isAnalogInput(mapping.input) ||
    output.rbAxis === proto.RockBandGuitarAxisType.RockBandGuitar_Pickup
  ) {
    return undefined;
  }
  // Using part of an axis is one of the settings copied, so it doesn't count towards the kind
  return restsInMiddle(output)
    ? 'stick'
    : calibratesAsTrigger({ ...mapping, section: undefined })
      ? 'trigger'
      : 'axis';
}

// Sticks, and what rests in the middle like one
function restsInMiddle(output: proto.IOutput) {
  return (
    !!outputEnumName(output)?.includes('Stick') ||
    output.midiPitchBend != null ||
    output.wheelAxis === proto.WheelAxisType.Wheel_Steering
  );
}

// The groups of settings an input has, and what has to be the same on another to copy each one to it
function settingKinds(mapping: proto.IMapping, type: proto.SubType) {
  const button = isButtonOutput(mapping.mapping, type);
  const axis = isAxisOutput(mapping.mapping);
  const analog = isAnalogInput(mapping.input);
  const kinds: Partial<Record<SettingGroup, string>> = {};
  // These keep their settings in the kit itself
  if (mapping.input.crkdDrum) {
    if (isDrum(mapping)) {
      kinds.crkdDebounce = 'crkd';
      kinds.crkdHoldTick = 'crkd';
      kinds.crkdRange = 'crkd';
    }
    if (button) {
      kinds.debounce = 'any';
    }
    return kinds;
  }
  if (button || isDrum(mapping)) {
    kinds.debounce = 'any';
  }
  // A cycling input's trigger is one of its own values
  if (button && analog && !mapping.input.cycle) {
    kinds.trigger = 'any';
    kinds.rapidTrigger = 'any';
  }
  const calibration = calibrationKind(mapping, type);
  if (calibration) {
    kinds.calibration = calibration;
  }
  if ((button || axis) && analog) {
    kinds.filter = 'any';
  }
  if (axis && !button && !analog) {
    kinds.pressed = restsInMiddle(mapping.mapping) ? 'stick' : 'axis';
  }
  return kinds;
}

export function settingGroups(mapping: proto.IMapping, type: proto.SubType): SettingGroup[] {
  const kinds = settingKinds(mapping, type);
  return SETTING_GROUPS.filter((group) => kinds[group]);
}

// Which of the groups can be copied from one input to another
export function copyableGroups(
  from: proto.IMapping,
  to: proto.IMapping,
  type: proto.SubType,
  groups: readonly SettingGroup[] = SETTING_GROUPS
): SettingGroup[] {
  const source = settingKinds(from, type);
  const target = settingKinds(to, type);
  return groups.filter((group) => source[group] && source[group] === target[group]);
}

// Whether two inputs are the same sort of thing, like two drum pads or two frets
export function similarInputs(a: proto.IMapping, b: proto.IMapping) {
  if (isDrum(a) || isDrum(b)) {
    return isDrum(a) && isDrum(b);
  }
  const field = (output: proto.IOutput) =>
    Object.entries(output).find(([, value]) => value != null)?.[0];
  return field(a.mapping) === field(b.mapping);
}

// An input with the settings in these groups from another. The CRKD ones aren't part of the mapping.
export function copySettings(
  from: proto.IMapping,
  to: proto.IMapping,
  type: proto.SubType,
  groups: readonly SettingGroup[]
): proto.IMapping {
  const copied = copyableGroups(from, to, type, groups);
  const next = { ...to };
  for (const group of copied) {
    if (group === 'debounce') {
      next.debounce = from.debounce;
      next.debounce100us = from.debounce100us;
      next.debounceMode = from.debounceMode;
    } else if (group === 'trigger') {
      next.input = {
        ...next.input,
        digitalTrigger: from.input.digitalTrigger,
        digitalTriggerValue: from.input.digitalTriggerValue,
        digitalMaxTriggerValue: from.input.digitalMaxTriggerValue,
      };
    } else if (group === 'rapidTrigger') {
      next.rapidTrigger = from.rapidTrigger ? { ...from.rapidTrigger } : null;
      // Travel needs a range to calibrate against, which stays the input's own
      if (next.rapidTrigger && next.min === next.max) {
        next.min = 0;
        next.max = 65535;
      }
    } else if (group === 'calibration') {
      next.min = from.min;
      next.max = from.max;
      if (from.mapping.midiNote == null) {
        next.center = from.center;
        next.deadzone = from.deadzone;
        next.section = from.section;
        next.sectionStart = from.sectionStart;
        next.sectionEnd = from.sectionEnd;
      }
    } else if (group === 'filter') {
      const filter = { ...from.filter };
      // Only axes have these two
      if (!isAxisOutput(to.mapping) || isButtonOutput(to.mapping, type)) {
        delete filter.highPassCutoff;
        delete filter.zpdWindow;
      }
      next.filter = Object.values(filter).some((value) => value != null) ? filter : null;
    } else if (group === 'pressed') {
      next.pressed = from.pressed;
      next.released = from.released;
    }
  }
  return copied.length > 0 ? withMidiVelocityFloor(next) : to;
}

// A profile with settings copied from one of its inputs to others
export function copySettingsInProfile(
  profile: proto.IProfile,
  fromIdx: number,
  targets: readonly number[],
  groups: readonly SettingGroup[]
): proto.IProfile {
  const type = profile.opts.deviceToEmulate;
  const from = profile.mappings![fromIdx];
  const copied = {
    ...profile,
    mappings: profile.mappings!.map((mapping, idx) =>
      idx !== fromIdx && targets.includes(idx) ? copySettings(from, mapping, type, groups) : mapping
    ),
  };
  // Strums that share a debounce all follow the one it was copied to
  const strum =
    profile.opts.combinedStrumDebounce &&
    groups.includes('debounce') &&
    targets.some((idx) => isStrumOutput(profile.mappings![idx].mapping, type));
  return strum ? withStrumDebounce(copied, mappingDebounce100us(from), from.debounceMode) : copied;
}
