import { proto } from './config.js';

type OutputKey = keyof proto.IOutput;

// The emulated types each instrument specific output can drive. The firmware picks the report
// layout from the output, not the profile, so these write the wrong report on any other type.
// Gamepad, keyboard, mouse, action and MIDI outputs work on every type, so they are left out.
const INSTRUMENT_OUTPUTS: Partial<Record<OutputKey, proto.SubType[]>> = {
  ghButton: [proto.SubType.GuitarHeroGuitar],
  ghAxis: [proto.SubType.GuitarHeroGuitar],
  rbButton: [proto.SubType.RockBandGuitar, proto.SubType.PowerGigGuitar],
  rbAxis: [proto.SubType.RockBandGuitar, proto.SubType.PowerGigGuitar],
  ghDrumAxis: [proto.SubType.GuitarHeroDrums],
  rbDrumButton: [proto.SubType.RockBandDrums, proto.SubType.PowerGigDrum],
  rbDrumAxis: [proto.SubType.RockBandDrums, proto.SubType.PowerGigDrum],
  ghlButton: [proto.SubType.LiveGuitar],
  ghlAxis: [proto.SubType.LiveGuitar],
  proButton: [proto.SubType.ProGuitarMustang, proto.SubType.ProGuitarSquier],
  proAxis: [
    proto.SubType.ProGuitarMustang,
    proto.SubType.ProGuitarSquier,
    proto.SubType.PowerGigGuitar,
  ],
  djhButton: [proto.SubType.DjHeroTurntable],
  djhAxis: [proto.SubType.DjHeroTurntable],
  divaAxis: [proto.SubType.ProjectDiva],
  divaTouch: [proto.SubType.ProjectDiva],
  gfButton: [proto.SubType.GuitarFreaks],
  dmButton: [proto.SubType.DrumMania],
  bmButton: [proto.SubType.BeatMania],
  popnButton: [proto.SubType.PopNMusic],
  kbmButton: [proto.SubType.KeyboardMania],
  proKeySingle: [proto.SubType.ProKeys],
  proKeyMultiple: [proto.SubType.ProKeys, proto.SubType.KeyboardMania],
  proKeyboardAxis: [proto.SubType.ProKeys],
  proKeyboardButton: [proto.SubType.ProKeys],
  wheelAxis: [proto.SubType.Wheel],
  wheelButton: [proto.SubType.Wheel],
  tabletAxis: [proto.SubType.DrawingTablet, proto.SubType.DrawsomeTablet],
  tabletButton: [proto.SubType.DrawingTablet, proto.SubType.DrawsomeTablet],
};

// The guitars Gamepad_StarPower can be mapped on, others only have the one select button
export function supportsStarPower(subType: proto.SubType | null | undefined): boolean {
  return subType === proto.SubType.GuitarHeroGuitar || subType === proto.SubType.RockBandGuitar;
}

// A Power Gig guitar is a Rock Band guitar that also sends the fret held on each string, and whether the
// string is picked, so it takes those from the pro guitar's outputs but none of its others
export function isGuitarStringAxis(axis: proto.ProGuitarAxisType): boolean {
  return (
    axis >= proto.ProGuitarAxisType.ProGuitar_LowEFret &&
    axis <= proto.ProGuitarAxisType.ProGuitar_HighEFretVelocity
  );
}

function setOutputKey(output: proto.IOutput | null | undefined): OutputKey | undefined {
  if (!output) {
    return undefined;
  }
  return (Object.keys(output) as OutputKey[]).find((key) => output[key] != null);
}

/**
 * Swaps GH guitar outputs for RB ones (or the reverse) on a GH / RB / Power Gig guitar profile. The ids line up
 * (frets 1-5, tap / solo 6-10, pedal 18, whammy 1, tilt 2), so only the output type changes.
 */
function convertGuitarFamily(m: proto.IMapping, subType: proto.SubType): proto.IMapping {
  const out = m.mapping;
  if (
    subType === proto.SubType.PowerGigGuitar &&
    out?.proAxis === proto.ProGuitarAxisType.ProGuitar_Tilt
  ) {
    return {
      ...m,
      mapping: { rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Tilt },
    };
  }
  if (subType === proto.SubType.RockBandGuitar || subType === proto.SubType.PowerGigGuitar) {
    if (out?.ghButton != null) {
      return { ...m, mapping: { rbButton: out.ghButton as number } };
    }
    if (out?.ghAxis != null) {
      return { ...m, mapping: { rbAxis: out.ghAxis as number } };
    }
  }
  if (subType === proto.SubType.GuitarHeroGuitar) {
    if (out?.rbButton != null) {
      return { ...m, mapping: { ghButton: out.rbButton as number } };
    }
    // RB's pickup selector has no GH equivalent, so it is left to be dropped
    if (out?.rbAxis != null && out.rbAxis !== proto.RockBandGuitarAxisType.RockBandGuitar_Pickup) {
      return { ...m, mapping: { ghAxis: out.rbAxis as number } };
    }
  }
  return m;
}

// The guitars that send their strum on the d-pad, as GH / RB guitars do on every console
const DPAD_STRUM_GUITARS: proto.SubType[] = [
  proto.SubType.GuitarHeroGuitar,
  proto.SubType.RockBandGuitar,
  proto.SubType.PowerGigGuitar,
  proto.SubType.RockRevolutionGuitar,
];

const STRUM_DPAD: [proto.GuitarHeroLiveGuitarButtonType, proto.GamepadButtonType][] = [
  [
    proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_StrumUp,
    proto.GamepadButtonType.Gamepad_DpadUp,
  ],
  [
    proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_StrumDown,
    proto.GamepadButtonType.Gamepad_DpadDown,
  ],
];

/**
 * Keeps the strum on the strum bar when switching between a 5 fret guitar and a GHL guitar. The 5
 * fret guitars strum with d-pad up / down, while GHL has its own strum outputs, so a strummed
 * d-pad would otherwise end up as GHL's d-pad (or GHL's strum would be dropped).
 */
function convertStrum(
  m: proto.IMapping,
  prevSubType: proto.SubType | null | undefined,
  subType: proto.SubType
): proto.IMapping {
  const out = m.mapping;
  if (
    subType === proto.SubType.LiveGuitar &&
    prevSubType != null &&
    DPAD_STRUM_GUITARS.includes(prevSubType)
  ) {
    const pair = STRUM_DPAD.find(([, dpad]) => dpad === out?.gamepadButton);
    return pair ? { ...m, mapping: { ghlButton: pair[0] } } : m;
  }
  if (DPAD_STRUM_GUITARS.includes(subType)) {
    const pair = STRUM_DPAD.find(([strum]) => strum === out?.ghlButton);
    return pair ? { ...m, mapping: { gamepadButton: pair[1] } } : m;
  }
  return m;
}

// The gamepad axes a wheel sends its steering and pedals on, see the firmware's WheelAxisMapping
const WHEEL_GAMEPAD_AXES: [proto.WheelAxisType, proto.GamepadAxisType][] = [
  [proto.WheelAxisType.Wheel_Steering, proto.GamepadAxisType.Gamepad_LeftStickX],
  [proto.WheelAxisType.Wheel_Accelerator, proto.GamepadAxisType.Gamepad_RightTrigger],
  [proto.WheelAxisType.Wheel_Brake, proto.GamepadAxisType.Gamepad_LeftTrigger],
];

/**
 * Swaps a gamepad axis for the wheel axis sent on it when the output is for a wheel, and a wheel
 * axis back to its gamepad axis for anything else. Both calibrate the same way (the steering is
 * centred, pedals rest at 0). The clutch and handbrake have no gamepad equivalent, so they are
 * left as they are, to be dropped. Any other output is returned unchanged.
 */
export function convertWheelOutput(output: proto.IOutput, subType: proto.SubType): proto.IOutput {
  if (subType === proto.SubType.Wheel) {
    const pair = WHEEL_GAMEPAD_AXES.find(([, gamepadAxis]) => gamepadAxis === output.gamepadAxis);
    return pair ? { wheelAxis: pair[0] } : output;
  }
  const pair = WHEEL_GAMEPAD_AXES.find(([wheelAxis]) => wheelAxis === output.wheelAxis);
  return pair ? { gamepadAxis: pair[1] } : output;
}

function convertWheelAxes(m: proto.IMapping, subType: proto.SubType): proto.IMapping {
  const mapping = m.mapping && convertWheelOutput(m.mapping, subType);
  return mapping === m.mapping ? m : { ...m, mapping };
}

// Star power goes back to being plain select on a type that can't have it
function convertStarPower(m: proto.IMapping, subType: proto.SubType): proto.IMapping {
  return m.mapping?.gamepadButton === proto.GamepadButtonType.Gamepad_StarPower &&
    !supportsStarPower(subType)
    ? { ...m, mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_Back } }
    : m;
}

function suitsSubType(m: proto.IMapping, subType: proto.SubType | null | undefined): boolean {
  const key = setOutputKey(m.mapping);
  const allowed = key && INSTRUMENT_OUTPUTS[key];
  if (subType === proto.SubType.PowerGigGuitar && m.mapping?.proAxis != null) {
    return isGuitarStringAxis(m.mapping.proAxis);
  }
  return !allowed || (subType != null && allowed.includes(subType));
}

/**
 * Fits a profile's mappings to the type it now emulates: GH and RB guitar outputs are converted,
 * the strum follows the strum bar between 5 fret and GHL guitars, and any other instrument output the new type can't drive is dropped instead of being left to
 * write the wrong report. Mappings are untouched unless the type changed.
 */
export function remapMappingsForSubType(
  prevSubType: proto.SubType | null | undefined,
  profile: proto.IProfile
): proto.IMapping[] | undefined {
  const subType = profile.opts?.deviceToEmulate;
  if (prevSubType === subType || !profile.mappings) {
    return profile.mappings;
  }
  return profile.mappings
    .map((m) =>
      subType != null
        ? convertWheelAxes(
            convertStarPower(
              convertStrum(convertGuitarFamily(m, subType), prevSubType, subType),
              subType
            ),
            subType
          )
        : m
    )
    .filter((m) => suitsSubType(m, subType));
}

/**
 * How many of a profile's mappings switching it to a new type would drop.
 */
export function countMappingsDroppedBySubType(
  profile: proto.IProfile,
  subType: proto.SubType
): number {
  const before = profile.mappings?.length ?? 0;
  const after = remapMappingsForSubType(profile.opts?.deviceToEmulate, {
    ...profile,
    opts: { ...profile.opts, deviceToEmulate: subType },
  })?.length;
  return before - (after ?? 0);
}
