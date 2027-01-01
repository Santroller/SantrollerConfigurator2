import { proto } from '@/components/SettingsContext/config';

// Rock Band and Pro guitars on PS3 and Xbox 360 send a solo fret as the normal fret plus one shared
// solo flag, so the firmware reads a fret as either normal or solo, never both. These spot mappings
// that don't fit that.

const RB_FRETS = [
  proto.RockBandGuitarButtonType.RockBandGuitar_Green,
  proto.RockBandGuitarButtonType.RockBandGuitar_Red,
  proto.RockBandGuitarButtonType.RockBandGuitar_Yellow,
  proto.RockBandGuitarButtonType.RockBandGuitar_Blue,
  proto.RockBandGuitarButtonType.RockBandGuitar_Orange,
];
const RB_SOLO_FRETS = [
  proto.RockBandGuitarButtonType.RockBandGuitar_SoloGreen,
  proto.RockBandGuitarButtonType.RockBandGuitar_SoloRed,
  proto.RockBandGuitarButtonType.RockBandGuitar_SoloYellow,
  proto.RockBandGuitarButtonType.RockBandGuitar_SoloBlue,
  proto.RockBandGuitarButtonType.RockBandGuitar_SoloOrange,
];
const PRO_FRETS = [
  proto.ProGuitarButtonType.ProGuitar_Green,
  proto.ProGuitarButtonType.ProGuitar_Red,
  proto.ProGuitarButtonType.ProGuitar_Yellow,
  proto.ProGuitarButtonType.ProGuitar_Blue,
  proto.ProGuitarButtonType.ProGuitar_Orange,
];
const PRO_SOLO_FRETS = [
  proto.ProGuitarButtonType.ProGuitar_SoloGreen,
  proto.ProGuitarButtonType.ProGuitar_SoloRed,
  proto.ProGuitarButtonType.ProGuitar_SoloYellow,
  proto.ProGuitarButtonType.ProGuitar_SoloBlue,
  proto.ProGuitarButtonType.ProGuitar_SoloOrange,
];

export type FretColour = 'green' | 'red' | 'yellow' | 'blue' | 'orange';
const COLOURS: FretColour[] = ['green', 'red', 'yellow', 'blue', 'orange'];

interface Fret {
  colour: number;
  solo: boolean;
  pro: boolean;
}

function fretOf(output: proto.IOutput | null | undefined): Fret | undefined {
  if (output?.rbButton != null) {
    const normal = RB_FRETS.indexOf(output.rbButton);
    if (normal >= 0) {
      return { colour: normal, solo: false, pro: false };
    }
    const solo = RB_SOLO_FRETS.indexOf(output.rbButton);
    if (solo >= 0) {
      return { colour: solo, solo: true, pro: false };
    }
  }
  if (output?.proButton != null) {
    const normal = PRO_FRETS.indexOf(output.proButton);
    if (normal >= 0) {
      return { colour: normal, solo: false, pro: true };
    }
    const solo = PRO_SOLO_FRETS.indexOf(output.proButton);
    if (solo >= 0) {
      return { colour: solo, solo: true, pro: true };
    }
  }
  return undefined;
}

function fretOutput(fret: Fret): proto.IOutput {
  return fret.pro
    ? { proButton: (fret.solo ? PRO_SOLO_FRETS : PRO_FRETS)[fret.colour] }
    : { rbButton: (fret.solo ? RB_SOLO_FRETS : RB_FRETS)[fret.colour] };
}

// Unset fields are null or undefined depending on where the object came from, and keys come in any
// order, so compare without either
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .filter((key) => (value as Record<string, unknown>)[key] != null)
        .sort()
        .map((key) => [key, canonical((value as Record<string, unknown>)[key])])
    );
  }
  return value;
}

function sameInput(a: proto.IInput | null | undefined, b: proto.IInput | null | undefined) {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

// The other half of a fret and solo fret pair bound to the same input as this mapping: as the
// console only has one solo flag, every press of that input is sent as the solo fret.
export function sharedSoloFret(
  mappings: proto.IMapping[],
  mappingIdx: number
): { colour: FretColour; other: number } | undefined {
  const mapping = mappings[mappingIdx];
  const fret = fretOf(mapping?.mapping);
  if (!mapping?.input || !fret || mapping.disabled) {
    return undefined;
  }
  const other = mappings.findIndex((m, idx) => {
    if (idx === mappingIdx || m.disabled) {
      return false;
    }
    const o = fretOf(m.mapping);
    return (
      o != null &&
      o.pro === fret.pro &&
      o.colour === fret.colour &&
      o.solo !== fret.solo &&
      sameInput(m.input, mapping.input)
    );
  });
  return other >= 0 ? { colour: COLOURS[fret.colour], other } : undefined;
}

// A fret read from a USB or Bluetooth guitar, where pressing its solo fret reads as only the solo
// fret. Without a mapping for that, the solo frets do nothing.
function hostFret(input: proto.IInput | null | undefined) {
  const host = input?.usbButton ?? input?.btButton;
  if (!host) {
    return undefined;
  }
  const fret = fretOf(host.button);
  return fret ? { usb: input?.usbButton != null, deviceid: host.deviceid, fret } : undefined;
}

export function missingHostSoloFret(
  mappings: proto.IMapping[],
  mappingIdx: number
): { colour: FretColour; add: proto.IMapping } | undefined {
  const mapping = mappings[mappingIdx];
  const host = hostFret(mapping?.input);
  if (!mapping || !host || host.fret.solo || mapping.disabled) {
    return undefined;
  }
  const covered = mappings.some((m) => {
    const other = hostFret(m.input);
    return (
      other != null &&
      other.usb === host.usb &&
      other.deviceid === host.deviceid &&
      other.fret.solo &&
      other.fret.pro === host.fret.pro &&
      other.fret.colour === host.fret.colour
    );
  });
  if (covered) {
    return undefined;
  }
  const soloButton = fretOutput({ ...host.fret, solo: true });
  const button = { deviceid: host.deviceid, button: soloButton };
  // A fret sent on as the same fret becomes the solo fret, anything else (a key, a Guitar Hero fret)
  // is sent the same either way
  const output = fretOf(mapping.mapping);
  const add: proto.IMapping = {
    ...mapping,
    mapping: output ? fretOutput({ ...output, solo: true }) : mapping.mapping,
    input: host.usb ? { usbButton: button } : { btButton: button },
  };
  return { colour: COLOURS[host.fret.colour], add };
}
