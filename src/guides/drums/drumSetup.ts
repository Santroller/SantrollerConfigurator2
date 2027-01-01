import { layoutFromKit, newDrumPad, nextPadId } from '@/components/Devices/drumKit';
import { analogPinInput, digitalPinInput } from '@/components/Devices/pinInput';
import { inputUsesDevice } from '@/components/Inputs/inputRegistry';
import { proto } from '@/components/SettingsContext/config';
import { ConfigState, useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { ensureDeviceToEmulate } from '../adapters/adapterLiveStatus';
import { wiredInput } from '../wiredInputs';

// An analog multiplexer puts every piezo on a single ADC pin (with velocity)
export const MUX_COM_PIN = 26;
export const MUX_SELECT_PINS = [2, 3, 4, 5];

// An ADS1115 reads 4 piezos, and the rest go straight to the Pico's own ADC pins
export const ADS_CHANNELS = 4;
export const ADS_PINS = { block: 0, sda: 8, scl: 9, interrupt: 10 };
export const ADC_PINS = [26, 27, 28];

// Rock Band kick pedals are a switch, so they go straight to a digital pin
export const KICK_SWITCH_PIN = 12;

export type DrumFamily = 'gh' | 'rb';
// Cymbals are optional on Rock Band kits
export type DrumLayout = 'gh' | 'rb' | 'rbCymbals';
export type MuxChip = '74hc4051' | 'cd4051' | '74hc4067' | 'cd4067';
export type DrumChip = 'ads1115' | MuxChip;

export const MUX_CHIPS: { value: MuxChip; label: string; sixteen: boolean; slow: boolean }[] = [
  { value: '74hc4051', label: '74HC4051', sixteen: false, slow: false },
  { value: 'cd4051', label: 'CD4051', sixteen: false, slow: true },
  { value: '74hc4067', label: '74HC4067', sixteen: true, slow: false },
  { value: 'cd4067', label: 'CD4067', sixteen: true, slow: true },
];

// The recommended one first
export const DRUM_CHIPS: { value: DrumChip; label: string }[] = [
  { value: 'ads1115', label: 'ADS1115' },
  ...MUX_CHIPS,
];

export interface DrumPad {
  key:
    | 'red'
    | 'yellow'
    | 'blue'
    | 'green'
    | 'orange'
    | 'yellowCymbal'
    | 'blueCymbal'
    | 'greenCymbal'
    | 'kick';
  // The multiplexer channel its piezo is on. None for a switch, which has a digital pin instead.
  channel?: number;
  colour?: 'red' | 'yellow' | 'blue' | 'green' | 'orange';
  output: proto.IOutput;
  // What it is on the drum kit the guide sets up
  type: proto.DrumPadType;
}

const { GuitarHeroDrumsAxisType: Gh, RockBandDrumsAxisType: Rb, DrumPadType: Type } = proto;

// Guitar Hero kits' yellow and orange are cymbals
const GH_PADS: DrumPad[] = [
  {
    key: 'red',
    channel: 0,
    colour: 'red',
    output: { ghDrumAxis: Gh.GuitarHeroDrums_RedPad },
    type: Type.DrumPadRed,
  },
  {
    key: 'yellow',
    channel: 1,
    colour: 'yellow',
    output: { ghDrumAxis: Gh.GuitarHeroDrums_YellowPad },
    type: Type.DrumPadYellowCymbal,
  },
  {
    key: 'blue',
    channel: 2,
    colour: 'blue',
    output: { ghDrumAxis: Gh.GuitarHeroDrums_BluePad },
    type: Type.DrumPadBlue,
  },
  {
    key: 'green',
    channel: 3,
    colour: 'green',
    output: { ghDrumAxis: Gh.GuitarHeroDrums_GreenPad },
    type: Type.DrumPadGreen,
  },
  {
    key: 'orange',
    channel: 4,
    colour: 'orange',
    output: { ghDrumAxis: Gh.GuitarHeroDrums_OrangePad },
    type: Type.DrumPadOrangeCymbal,
  },
  {
    key: 'kick',
    channel: 5,
    output: { ghDrumAxis: Gh.GuitarHeroDrums_KickPedal },
    type: Type.DrumPadKick,
  },
];

const RB_PADS: DrumPad[] = [
  {
    key: 'red',
    channel: 0,
    colour: 'red',
    output: { rbDrumAxis: Rb.RockBandDrums_RedPad },
    type: Type.DrumPadRed,
  },
  {
    key: 'yellow',
    channel: 1,
    colour: 'yellow',
    output: { rbDrumAxis: Rb.RockBandDrums_YellowPad },
    type: Type.DrumPadYellow,
  },
  {
    key: 'blue',
    channel: 2,
    colour: 'blue',
    output: { rbDrumAxis: Rb.RockBandDrums_BluePad },
    type: Type.DrumPadBlue,
  },
  {
    key: 'green',
    channel: 3,
    colour: 'green',
    output: { rbDrumAxis: Rb.RockBandDrums_GreenPad },
    type: Type.DrumPadGreen,
  },
];

const RB_CYMBALS: DrumPad[] = [
  {
    key: 'yellowCymbal',
    channel: 4,
    colour: 'yellow',
    output: { rbDrumAxis: Rb.RockBandDrums_YellowCymbal },
    type: Type.DrumPadYellowCymbal,
  },
  {
    key: 'blueCymbal',
    channel: 5,
    colour: 'blue',
    output: { rbDrumAxis: Rb.RockBandDrums_BlueCymbal },
    type: Type.DrumPadBlueCymbal,
  },
  {
    key: 'greenCymbal',
    channel: 6,
    colour: 'green',
    output: { rbDrumAxis: Rb.RockBandDrums_GreenCymbal },
    type: Type.DrumPadGreenCymbal,
  },
];

const RB_KICK: DrumPad = {
  key: 'kick',
  output: { rbDrumButton: proto.RockBandDrumsButtonType.RockBandDrums_Kick1Pedal },
  type: Type.DrumPadKick,
};

export const DRUM_LAYOUTS: Record<DrumLayout, DrumPad[]> = {
  gh: GH_PADS,
  rb: [...RB_PADS, RB_KICK],
  rbCymbals: [...RB_PADS, ...RB_CYMBALS, RB_KICK],
};

export const layoutFamily = (layout: DrumLayout): DrumFamily => (layout === 'gh' ? 'gh' : 'rb');

export function drumFamily(state: ConfigState): DrumFamily {
  return state.config.profiles?.[state.currentProfile]?.opts.deviceToEmulate ===
    proto.SubType.RockBandDrums
    ? 'rb'
    : 'gh';
}

// Whether a pad is on an ADC pin of the Pico's while the rest are on an ADS1115
const isPastAds = (pad: DrumPad) => pad.channel != null && pad.channel >= ADS_CHANNELS;

export function sameOutput(a: proto.IOutput | null | undefined, b: proto.IOutput) {
  const [key, value] = Object.entries(b)[0];
  return a?.[key as keyof proto.IOutput] === value;
}

// The multiplexer the drum kit's pads are on, whatever pins it's been moved to, or one that's on the
// guide's pin
export function findMux(state: ConfigState) {
  const statuses = Object.values(state.deviceStatus);
  const pad = statuses
    .flatMap((d) => d.device.drumKit?.pads ?? [])
    .find((p) => p.input?.multiplexer != null);
  const used = pad && state.deviceStatus[pad.input!.multiplexer!.deviceid];
  return used?.device.multiplexer
    ? used
    : statuses.find((d) => d.device.multiplexer?.inputPin === MUX_COM_PIN);
}

const picked = (pin: number | null | undefined, guide: number) =>
  pin != null && pin >= 0 ? pin : guide;

// The multiplexer's pins once it's on, or the ones it's added with
export function muxPins(mux: proto.IMultiplexerDevice | null | undefined) {
  const [s0, s1, s2, s3] = [mux?.s0Pin, mux?.s1Pin, mux?.s2Pin, mux?.s3Pin].map((pin, i) =>
    picked(pin, MUX_SELECT_PINS[i])
  );
  return { com: picked(mux?.inputPin, MUX_COM_PIN), s0, s1, s2, s3 };
}

// The chip a multiplexer is set up as
export function muxChip(mux: proto.IMultiplexerDevice | null | undefined) {
  return MUX_CHIPS.find((c) => c.sixteen === !!mux?.sixteenChannel && c.slow === !!mux?.slow)
    ?.value;
}

export const findKit = (state: ConfigState) =>
  Object.values(state.deviceStatus).find((d) => d.device.drumKit);

const redInput = (state: ConfigState) =>
  findKit(state)?.device.drumKit?.pads?.find((p) => p.type === proto.DrumPadType.DrumPadRed)?.input;

// The ADS1115 the drum kit's pads are on, whatever pins it's been moved to, or one that's on the guide's pins
export function findAds(state: ConfigState) {
  const used = redInput(state)?.ads1115?.deviceid;
  const status = used == null ? undefined : state.deviceStatus[used];
  return status?.device.ads1115
    ? status
    : Object.values(state.deviceStatus).find(
        (d) => !d.parentId && d.device.ads1115?.i2c?.sda === ADS_PINS.sda
      );
}

// The ADS1115's pins once it's on, or the ones it's added with
export function adsPins(ads: proto.IADS1115Device | null | undefined) {
  const wired = ads?.i2c && ads.i2c.sda >= 0 && ads.i2c.scl >= 0;
  const { block, sda, scl } = wired ? ads.i2c : ADS_PINS;
  return { block, sda, scl, interrupt: picked(ads?.interrupt, ADS_PINS.interrupt) };
}

const hasAdsPins = (ads: proto.IADS1115Device | null | undefined) =>
  !!ads?.i2c && [ads.i2c.sda, ads.i2c.scl, ads.interrupt].every((pin) => pin >= 0);

/** The chip the drum kit's pads are on, or the one that's on the guide's pins */
export function drumChip(state: ConfigState): DrumChip | undefined {
  const red = redInput(state);
  const mux = findMux(state)?.device.multiplexer;
  const onAds = red?.ads1115 || (!red?.multiplexer && findAds(state));
  return onAds ? 'ads1115' : mux ? muxChip(mux) : undefined;
}

// The pin an input is on, if it's one wired the way the guide wires this pad
function directPin(pad: DrumPad, input: proto.IInput | null | undefined) {
  const gpio = input?.gpio;
  return gpio && gpio.pin >= 0 && gpio.analog === (pad.channel != null) ? gpio.pin : undefined;
}

/**
 * The pins for the pads that go straight to the Pico with an ADS1115 (and the kick switch with any chip): the
 * ones they're on already, or the guide's
 */
export function directPins(
  kit: proto.IDrumKitDevice | null | undefined,
  layout: DrumLayout
): Partial<Record<DrumPad['key'], number>> {
  const direct = DRUM_LAYOUTS[layout].filter((pad) => pad.channel == null || isPastAds(pad));
  const guide = direct.map((pad) =>
    pad.channel == null ? KICK_SWITCH_PIN : ADC_PINS[pad.channel - ADS_CHANNELS]
  );
  const current = direct.map(
    (pad, i) => directPin(pad, kit?.pads?.find((p) => p.type === pad.type)?.input) ?? guide[i]
  );
  // Pads that were moved can be on a pin the guide gives to another one
  const pins = new Set(current).size === current.length ? current : guide;
  return Object.fromEntries(direct.map((pad, i) => [pad.key, pins[i]]));
}

// Whether an input is where the guide wires this pad, for the chip the kit is on
function isInPlace(state: ConfigState, pad: DrumPad, input: proto.IInput | null | undefined) {
  const onAds = drumChip(state) === 'ads1115';
  if (pad.channel == null || (onAds && isPastAds(pad))) {
    return directPin(pad, input) != null;
  }
  const reader = onAds ? findAds(state) : findMux(state);
  const wired = onAds ? input?.ads1115 : input?.multiplexer;
  return !!reader && wired?.deviceid === Number(reader.id) && wired.channel === pad.channel;
}

// Whether a pad on the kit is one the guide put there for another layout
function isLeftOver(state: ConfigState, layout: DrumLayout, { type, input }: proto.IDrumPad) {
  return (
    !DRUM_LAYOUTS[layout].some((pad) => pad.type === type) &&
    Object.values(DRUM_LAYOUTS)
      .flat()
      .some((pad) => pad.type === type && isInPlace(state, pad, input))
  );
}

const hasLeftOvers = (state: ConfigState, layout: DrumLayout) =>
  !!findKit(state)?.device.drumKit?.pads?.some((pad) => isLeftOver(state, layout, pad));

/** The layout the profile and its drum kit are set up as */
export function drumLayout(state: ConfigState): DrumLayout {
  if (drumFamily(state) === 'gh') {
    return 'gh';
  }
  return hasLeftOvers(state, 'rb') ? 'rbCymbals' : 'rb';
}

// Whether the chip has its pins, and every pad of the profile's kit is where the guide wires it
export function isDrumKitConfigured(state: ConfigState) {
  const layout = drumLayout(state);
  if (drumChip(state) === 'ads1115') {
    if (!hasAdsPins(findAds(state)?.device.ads1115)) {
      return false;
    }
  } else {
    const mux = findMux(state)?.device.multiplexer;
    const pins = mux && [mux.inputPin, mux.s0Pin, mux.s1Pin, mux.s2Pin];
    if (!pins?.every((pin) => pin >= 0) || (mux!.sixteenChannel && mux!.s3Pin < 0)) {
      return false;
    }
  }
  return (
    !hasLeftOvers(state, layout) && countMappedPads(state, layout) === DRUM_LAYOUTS[layout].length
  );
}

/** Number of the layout's pads that read from where the guide wires them */
export function countMappedPads(state: ConfigState, layout: DrumLayout) {
  const mappings = state.config.profiles?.[state.currentProfile]?.mappings ?? [];
  return DRUM_LAYOUTS[layout].filter((pad) =>
    // On the guide's drum kit, or straight on the chip or pin
    mappings.some(
      (m) => sameOutput(m.mapping, pad.output) && isInPlace(state, pad, wiredInput(state, m.input))
    )
  ).length;
}

// Adds (or updates) the multiplexer on GP26 with select pins GP2 - GP4 (GP5 for 16 channels)
function ensureMux(chip: MuxChip): number {
  const { sixteen, slow } = MUX_CHIPS.find((c) => c.value === chip)!;
  const store = useConfigStore.getState();
  const existing = findMux(store);
  // Pins changed on the wiring step stay where they are, only the chip's settings change
  const pins = muxPins(existing?.device.multiplexer);
  const settings: proto.IMultiplexerDevice = {
    inputPin: pins.com,
    s0Pin: pins.s0,
    s1Pin: pins.s1,
    s2Pin: pins.s2,
    s3Pin: sixteen ? pins.s3 : -1,
    sixteenChannel: sixteen,
    slow,
  };
  if (existing) {
    store.updateDevice(
      { ...existing.device, multiplexer: { ...existing.device.multiplexer!, ...settings } },
      existing.id
    );
    return Number(existing.id);
  }
  return Number(
    store.addDevice('multiplexer', undefined, (device) => {
      device.multiplexer = { ...device.multiplexer, ...settings } as proto.IMultiplexerDevice;
    })
  );
}

// Adds the ADS1115, or gives the one already there any pins it's missing
function ensureAds(): number {
  const store = useConfigStore.getState();
  const existing = findAds(store);
  const { interrupt, ...bus } = adsPins(existing?.device.ads1115);
  const withPins = (ads: proto.IADS1115Device): proto.IADS1115Device => ({
    ...ads,
    i2c: { ...ads.i2c, ...bus },
    interrupt,
  });
  if (existing) {
    store.updateDevice(
      { ...existing.device, ads1115: withPins(existing.device.ads1115!) },
      existing.id
    );
    return Number(existing.id);
  }
  return Number(
    store.addDevice('ads1115', undefined, (device) => {
      device.ads1115 = withPins(device.ads1115!);
    })
  );
}

/**
 * Adds (or updates) the chip, switches the profile to the layout's drum kit type, and puts each pad on a drum
 * kit on its channel or pin, then maps the profile's lanes from the kit (replacing the mappings it had for
 * them), so running it twice doesn't duplicate them.
 */
export function configureDrumKit(layout: DrumLayout, chip: DrumChip) {
  const before = useConfigStore.getState();
  const oldReaders = [findMux(before), findAds(before)].flatMap((d) => (d ? [Number(d.id)] : []));
  const pins = directPins(findKit(before)?.device.drumKit, layout);
  const onAds = chip === 'ads1115';
  const deviceid = onAds ? ensureAds() : ensureMux(chip);
  const inputOf = (pad: DrumPad): proto.IInput => {
    const { channel } = pad;
    if (channel == null) {
      return digitalPinInput(pins[pad.key]);
    }
    if (!onAds) {
      return { multiplexer: { deviceid, channel } };
    }
    return isPastAds(pad) ? analogPinInput(pins[pad.key]) : { ads1115: { deviceid, channel } };
  };

  const subType =
    layoutFamily(layout) === 'rb' ? proto.SubType.RockBandDrums : proto.SubType.GuitarHeroDrums;
  ensureDeviceToEmulate([subType], subType);

  // The pads go on a drum kit, which the profile is then mapped from
  const kitId = placePads(layout, inputOf, before);
  const store = useConfigStore.getState();
  const idx = store.currentProfile;
  const profile = store.config.profiles?.[idx];
  const kit = store.deviceStatus[kitId]?.device.drumKit;
  if (profile && kit) {
    // Lanes the kit no longer has a pad for would be left on ones that are gone
    const ids = (kit.pads ?? []).map((pad) => pad.id);
    const kept = (profile.mappings ?? []).filter(
      ({ input }) => input?.drumKit?.deviceid !== Number(kitId) || ids.includes(input.drumKit.pad)
    );
    store.updateProfile(
      { ...profile, mappings: layoutFromKit(kept, Number(kitId), kit, subType) },
      idx
    );
  }
  oldReaders.forEach(releaseReader);
}

/**
 * Puts the layout's pads on a drum kit: the kit already there (keeping its other pads, apart from ones the
 * guide put there for another layout), or a new one. Returns its id.
 */
function placePads(
  layout: DrumLayout,
  inputOf: (pad: DrumPad) => proto.IInput,
  before: ConfigState
): string {
  const store = useConfigStore.getState();
  const existing = findKit(store);
  if (!existing) {
    return store.addDevice('drumKit', undefined, (device) => {
      device.drumKit = {
        pads: DRUM_LAYOUTS[layout].map((pad, i) => ({
          ...newDrumPad(i, pad.type),
          input: inputOf(pad),
        })),
      };
    });
  }
  const pads = (existing.device.drumKit!.pads ?? []).filter(
    (pad) => !isLeftOver(before, layout, pad)
  );
  for (const pad of DRUM_LAYOUTS[layout]) {
    const current = pads.findIndex((p) => p.type === pad.type);
    if (current === -1) {
      pads.push({ ...newDrumPad(nextPadId({ pads }), pad.type), input: inputOf(pad) });
    } else {
      pads[current] = { ...pads[current], input: inputOf(pad) };
    }
  }
  store.updateDevice({ ...existing.device, drumKit: { pads } }, existing.id);
  return existing.id;
}

// Removes a chip the kit has moved off, unless something else still reads from it
function releaseReader(id: number) {
  const store = useConfigStore.getState();
  const uses = (input: proto.IInput | null | undefined) => !!input && inputUsesDevice(input, id);
  const used =
    Object.values(store.deviceStatus).some(
      ({ device }) =>
        uses(device.singleInput?.input) || device.drumKit?.pads?.some((pad) => uses(pad.input))
    ) ||
    (store.config.profiles ?? []).some(
      (profile) =>
        profile.mappings?.some((m) => uses(m.input)) ||
        profile.leds?.some((led) => uses(led.mapping?.inputMapping?.input)) ||
        profile.assignments?.some((list) =>
          list.assignments?.some((a) => uses(a.input?.input) || uses(a.inputAnyTime?.input))
        ) ||
        profile.standbyWake?.some((wake) => uses(wake.input))
    );
  if (!used) {
    store.deleteDevice(`${id}`);
  }
}
