import i18next from 'i18next';
import { DeviceStatusLike, getDefaultMappings } from '@/components/Defaults/defaultMappings';
import { getDeviceCategory, isDeviceKind } from '@/components/Devices/deviceRegistry';
import {
  getHostSourceType,
  getProfileSlotIds,
  moveWiiDrumNotesToMidiSlot,
} from '@/components/Inputs/inputRegistry';
import { proto } from '@/components/SettingsContext/config';
import { isPinnedProfile } from '@/components/SettingsContext/pinnedProfiles';
import { truncateProfileName } from '@/components/SettingsContext/profileName';
import {
  ConfigState,
  profileInsertIndex,
  useConfigStore,
} from '@/components/SettingsContext/SettingsContext';
import { findDeviceStatus } from '../guideConfig';

// A kind of controller plugged into the board: what the profile emulates, and the slot that reads
// it. A slot only matches its own kind of controller, so each kind gets a profile of its own, used
// once for every matching controller plugged in.
export interface HostDevice {
  key: string;
  type: proto.SubType;
  slot: proto.IProfileAssignmentInfo;
  // Where its default mappings come from
  defaults: 'usbHost' | 'midiSerial' | 'wii' | 'psx' | 'snes' | 'joybus' | 'bt' | 'gpio';
  // The translation for its name, when it isn't just the kind of controller
  label?: string;
  // The translation its profile is named with, given the name, eg Wii {{name}}
  profileName?: string;
  // The defaults for these ports follow the controller that's plugged in, so this says which to give
  plugged?: DeviceStatusLike;
}

export interface HostDeviceGroup {
  key: string;
  devices: HostDevice[];
  // Only one of these can be used at a time, so there's no selecting all of them
  takeTurns?: boolean;
}

const usbDevice = (type: proto.SubType): HostDevice => ({
  key: `usb-${proto.SubType[type]}`,
  type,
  slot: { usbType: type },
  defaults: 'usbHost',
});

// The controllers people plug into a USB host port
export const USB_DEVICES = [
  proto.SubType.GuitarHeroGuitar,
  proto.SubType.RockBandGuitar,
  proto.SubType.LiveGuitar,
  proto.SubType.GuitarHeroDrums,
  proto.SubType.RockBandDrums,
  proto.SubType.DjHeroTurntable,
  proto.SubType.ProKeys,
  proto.SubType.Gamepad,
].map(usbDevice);

// The rest of what the port can read, which fewer people have
const USB_MORE_DEVICES = [
  proto.SubType.Dancepad,
  proto.SubType.Taiko,
  proto.SubType.Wheel,
  proto.SubType.DrawingTablet,
  proto.SubType.KeyboardMouse,
  proto.SubType.Skylanders,
  proto.SubType.DisneyInfinity,
  proto.SubType.LegoDimensions,
].map(usbDevice);

// A USB microphone, passed through as a microphone of its own
export const USB_AUDIO_DEVICES = [usbDevice(proto.SubType.Microphone)];

// MIDI gear, through a 5-pin DIN port or plugged into the USB host port. The channels are the ones
// the MIDI defaults use: 10 for percussion, 1 for a keyboard.
export const MIDI_DRUMS: HostDevice = {
  key: 'midi-drums',
  type: proto.SubType.GuitarHeroDrums,
  slot: { midiChannel: 10 },
  defaults: 'midiSerial',
  label: 'guides.finish.hostDevices.midi.drums',
};
export const MIDI_DEVICES: HostDevice[] = [
  MIDI_DRUMS,
  {
    key: 'midi-keys',
    type: proto.SubType.ProKeys,
    slot: { midiChannel: 1 },
    defaults: 'midiSerial',
    label: 'guides.finish.hostDevices.midi.keys',
  },
  {
    key: 'midi-pro-guitar',
    type: proto.SubType.ProGuitarSquier,
    slot: { midiProGuitar: proto.SubType.ProGuitarSquier },
    defaults: 'midiSerial',
    label: 'guides.finish.hostDevices.midi.proGuitar',
  },
];

const wiiDevice = (ext: proto.WiiExtType, type: proto.SubType): HostDevice => ({
  key: `wii-${proto.WiiExtType[ext]}`,
  type,
  slot: { wiiExt: ext },
  defaults: 'wii',
  label: `wiiExt.${proto.WiiExtType[ext]}`,
  profileName: 'guides.finish.hostDevices.names.wii',
  plugged: { wiiExtType: ext },
});

// Wii extensions, through a Wii adapter
export const WII_DEVICES = [
  wiiDevice(proto.WiiExtType.WiiGuitarHeroGuitar, proto.SubType.GuitarHeroGuitar),
  wiiDevice(proto.WiiExtType.WiiGuitarHeroDrums, proto.SubType.GuitarHeroDrums),
  wiiDevice(proto.WiiExtType.WiiDjHeroTurntable, proto.SubType.DjHeroTurntable),
  wiiDevice(proto.WiiExtType.WiiTaikoNoTatsujinController, proto.SubType.Taiko),
  wiiDevice(proto.WiiExtType.WiiClassicController, proto.SubType.Gamepad),
  wiiDevice(proto.WiiExtType.WiiClassicControllerPro, proto.SubType.Gamepad),
  wiiDevice(proto.WiiExtType.WiiNunchuk, proto.SubType.Gamepad),
];

const ps2Device = (cnt: proto.PS2ControllerType, type: proto.SubType): HostDevice => ({
  key: `ps2-${proto.PS2ControllerType[cnt]}`,
  type,
  slot: { ps2Cnt: cnt },
  defaults: 'psx',
  label: `ps2Cnt.${proto.PS2ControllerType[cnt]}`,
  profileName: 'guides.finish.hostDevices.names.ps2',
  plugged: { ps2CntType: cnt },
});

// PS1 and PS2 controllers, through a PS2 adapter
export const PS2_DEVICES = [
  ps2Device(proto.PS2ControllerType.PS2ControllerTypeGuitar, proto.SubType.GuitarHeroGuitar),
  ps2Device(proto.PS2ControllerType.PS2ControllerTypeDualshock2, proto.SubType.Gamepad),
  ps2Device(proto.PS2ControllerType.PS2ControllerTypeDualshock, proto.SubType.Gamepad),
  ps2Device(proto.PS2ControllerType.PS2ControllerTypeDigital, proto.SubType.Gamepad),
  ps2Device(proto.PS2ControllerType.PS2ControllerTypeTaiko, proto.SubType.Taiko),
  ps2Device(proto.PS2ControllerType.PS2ControllerTypePopNMusic, proto.SubType.PopNMusic),
  ps2Device(proto.PS2ControllerType.PS2ControllerTypeGuitarFreaks, proto.SubType.GuitarFreaks),
  ps2Device(proto.PS2ControllerType.PS2ControllerTypeDrumMania, proto.SubType.DrumMania),
];

const snesDevice = (cnt: proto.SNESControllerType, type: proto.SubType): HostDevice => ({
  key: `snes-${proto.SNESControllerType[cnt]}`,
  type,
  slot: { snesCnt: cnt },
  defaults: 'snes',
  label: `snesCnt.${proto.SNESControllerType[cnt]}`,
  plugged: { snesCntType: cnt },
});

// SNES and NES controllers, through a controller port
export const SNES_DEVICES = [
  snesDevice(proto.SNESControllerType.SNESControllerSNES, proto.SubType.Gamepad),
  snesDevice(proto.SNESControllerType.SNESControllerNES, proto.SubType.Gamepad),
  snesDevice(proto.SNESControllerType.SNESControllerMouse, proto.SubType.KeyboardMouse),
];

// GameCube and N64 controllers, through a controller port
export const JOYBUS_DEVICES = [
  proto.JoybusControllerType.JoybusControllerGameCube,
  proto.JoybusControllerType.JoybusControllerN64,
].map((cnt): HostDevice => ({
  key: `joybus-${proto.JoybusControllerType[cnt]}`,
  type: proto.SubType.Gamepad,
  slot: { joybusCnt: cnt },
  defaults: 'joybus',
  label: `joybusCnt.${proto.JoybusControllerType[cnt]}`,
  plugged: { joybusCntType: cnt },
}));

// The wireless controllers made for the Xbox 360, which reach the board through an RF module's
// receiver on the USB host port, so they're read the same as USB controllers
export const XBOX360_RF_DEVICES = USB_DEVICES.filter((device) =>
  [
    proto.SubType.GuitarHeroGuitar,
    proto.SubType.RockBandGuitar,
    proto.SubType.GuitarHeroDrums,
    proto.SubType.RockBandDrums,
    proto.SubType.ProKeys,
    proto.SubType.Gamepad,
  ].includes(device.type)
);

// The controllers that connect over Bluetooth: pads report themselves as gamepads, and instruments
// as what they are, through a Wii Remote, a PS4 / PS5 dongle-less instrument or another Santroller
export const BT_DEVICES = [
  proto.SubType.GuitarHeroGuitar,
  proto.SubType.RockBandGuitar,
  proto.SubType.LiveGuitar,
  proto.SubType.GuitarHeroDrums,
  proto.SubType.RockBandDrums,
  proto.SubType.DjHeroTurntable,
  proto.SubType.Gamepad,
].map((type): HostDevice => ({
  key: `bt-${proto.SubType[type]}`,
  type,
  slot: { bluetoothType: type },
  defaults: 'bt',
  profileName: 'guides.finish.hostDevices.names.bluetooth',
}));

const wiredDevice = (type: proto.SubType): HostDevice => ({
  key: `wired-${proto.SubType[type]}`,
  type,
  // Claims the board's own pins, so a second wired profile takes turns with this one instead of
  // showing up as a second controller
  slot: { localInputs: {} },
  defaults: 'gpio',
});

// Controllers built on the board itself, with their buttons on its pins
// The common ones come first, in the same order as the USB ones.
const WIRED_TYPES = new Set([
  ...USB_DEVICES.map((device) => device.type),
  ...Object.values(proto.SubType).filter((type): type is proto.SubType => typeof type === 'number'),
]);
// These only pass on what's plugged into a USB port
const USB_ONLY_TYPES = [
  proto.SubType.Unknown,
  proto.SubType.Microphone,
  proto.SubType.Skylanders,
  proto.SubType.DisneyInfinity,
  proto.SubType.LegoDimensions,
];
export const WIRED_DEVICES = [...WIRED_TYPES]
  .filter((type) => !USB_ONLY_TYPES.includes(type))
  .map(wiredDevice);

// What a Wii Remote's extension port has an equivalent of: a guitar, drums, turntable or Classic Controller
const WII_TYPES = [
  proto.SubType.GuitarHeroGuitar,
  proto.SubType.GuitarHeroDrums,
  proto.SubType.DjHeroTurntable,
  proto.SubType.Gamepad,
];

// The kinds of controller that can be read with these types of device set up, by how they connect, and
// that the output can show up as
export function hostDeviceGroups(deviceTypes: string[], output: ProfileOutput = 'usb') {
  const has = (...types: string[]) => types.some((type) => deviceTypes.includes(type));
  const groups: HostDeviceGroup[] = [
    ...(has('usbHost')
      ? [
          { key: 'usb', devices: [...USB_DEVICES, ...USB_MORE_DEVICES] },
          { key: 'usbAudio', devices: USB_AUDIO_DEVICES },
        ]
      : []),
    // MIDI gear is read the same whichever way it's plugged in
    ...(has('midiSerial', 'usbHost')
      ? [{ key: has('midiSerial') ? 'midi' : 'midiOverUsb', devices: MIDI_DEVICES }]
      : has('bhDrum', 'worldTourDrum')
        ? [{ key: 'midi', devices: [MIDI_DRUMS] }]
        : []),
    ...(has('wii') ? [{ key: 'wii', devices: WII_DEVICES }] : []),
    ...(has('psx') ? [{ key: 'ps2', devices: PS2_DEVICES }] : []),
    ...(has('snes') ? [{ key: 'snes', devices: SNES_DEVICES }] : []),
    ...(has('joybus') ? [{ key: 'joybus', devices: JOYBUS_DEVICES }] : []),
    ...(has('bt') ? [{ key: 'bluetooth', devices: BT_DEVICES }] : []),
    { key: 'wired', devices: WIRED_DEVICES, takeTurns: true },
  ];
  if (output !== 'wiimote' && output !== 'wii') {
    return groups;
  }
  return groups
    .map((group) => ({
      ...group,
      devices: group.devices.filter((device) => WII_TYPES.includes(device.type)),
    }))
    .filter((group) => group.devices.length > 0);
}

const ALL_DEVICES = () => [
  ...USB_DEVICES,
  ...USB_MORE_DEVICES,
  ...USB_AUDIO_DEVICES,
  ...MIDI_DEVICES,
  ...WII_DEVICES,
  ...PS2_DEVICES,
  ...SNES_DEVICES,
  ...JOYBUS_DEVICES,
  ...BT_DEVICES,
];

const DRUM_TYPES = [proto.SubType.GuitarHeroDrums, proto.SubType.RockBandDrums];

const AUTO: proto.IProfileAssignmentInfo = {
  consoleType: {
    consoleType: null,
    forcedType: null,
    xinputOnWindows: true,
    ps4OrPs5Mode: false,
    ps4OrPs5Auto: true,
  },
};

// What a profile can show up as a controller on. The names match assignments.emulation_mode.
export const OUTPUTS = {
  usb: AUTO,
  bluetooth: { bluetooth: proto.BluetoothMode.BTStandard },
  wiimote: { bluetooth: proto.BluetoothMode.BTWiimote },
  ps2: { ps2Emulation: {} },
  wii: { wiiEmulation: {} },
  joybus: { joybusEmulation: {} },
  snes: { snesEmulation: {} },
} satisfies Record<string, proto.IProfileAssignmentInfo>;
export type ProfileOutput = keyof typeof OUTPUTS;

// The outputs there are with these types of device set up. USB is always there.
export function profileOutputs(deviceTypes: string[]): ProfileOutput[] {
  const needs: Record<ProfileOutput, string | undefined> = {
    usb: undefined,
    bluetooth: 'bt',
    wiimote: 'bt',
    ps2: 'psxEmulation',
    wii: 'wiiEmulation',
    joybus: 'joybusEmulation',
    snes: 'snesEmulation',
  };
  return (Object.keys(OUTPUTS) as ProfileOutput[]).filter((output) => {
    const type = needs[output];
    return !type || deviceTypes.includes(type);
  });
}

// The rules of a profile that are for an output, or all of them without one
export function rulesFor(profile: proto.IProfile, output?: ProfileOutput) {
  const rules = (profile.assignments ?? []).map((list) => list.assignments ?? []);
  if (!output) {
    return rules;
  }
  const field = Object.keys(OUTPUTS[output])[0] as keyof proto.IProfileAssignmentInfo;
  return rules.filter((rule) =>
    rule.some(
      (item) =>
        item[field] != null &&
        // A Wii Remote is an output of its own. The other Bluetooth modes are both a gamepad.
        (field !== 'bluetooth' ||
          (item.bluetooth === proto.BluetoothMode.BTWiimote) === (output === 'wiimote'))
    )
  );
}

// How many profiles use just the board's own pins for an output
export function wiredProfileCount(
  profiles: proto.IProfile[] | null | undefined,
  output: ProfileOutput
) {
  return (profiles ?? []).filter((profile) =>
    rulesFor(profile, output).some((rule) => rule.every((item) => getHostSourceType(item) == null))
  ).length;
}

// Parts of a guitar, turntable or drum kit that's been wired up, whatever else can be plugged into it
const isInstrumentPart = (type: string) =>
  isDeviceKind(type) && getDeviceCategory(type) === 'instruments';

/**
 * Whether this is an adapter that controllers plug into, rather than a controller itself. Going by its
 * profiles, as a wired guitar can have a USB port too, for a dongle or a pad. Bluetooth on its own
 * with no profiles yet could just be how a wired one connects.
 */
export function isAdapter(
  deviceTypes: string[],
  profiles: proto.IProfile[] | null | undefined
): boolean {
  const ports = hostDeviceGroups(deviceTypes).filter(({ key }) => key !== 'wired');
  if (ports.length === 0 || deviceTypes.some(isInstrumentPart)) {
    return false;
  }
  const own = (profiles ?? []).filter((profile) => !isPinnedProfile(profile));
  return own.length === 0
    ? ports.some(({ key }) => key !== 'bluetooth')
    : own.every((profile) =>
        rulesFor(profile).every((rule) => rule.some((item) => getHostSourceType(item) != null))
      );
}

const GAMEPAD: proto.IProfileAssignmentInfo = { usbType: proto.SubType.Gamepad };

// Whether a profile already reads this kind of controller, for one output if it's given. Any drum profile reading MIDI counts as
// the MIDI drum kit, whichever channel the MIDI DIN guide put it on.
function reads(profile: proto.IProfile, device: HostDevice, output?: ProfileOutput) {
  const items = rulesFor(profile, output).flat();
  if (device === MIDI_DRUMS) {
    return (
      DRUM_TYPES.includes(profile.opts?.deviceToEmulate ?? proto.SubType.Gamepad) &&
      items.some((item) => item.midiChannel != null)
    );
  }
  if (device.slot.midiChannel != null) {
    return (
      profile.opts?.deviceToEmulate === device.type &&
      items.some((item) => item.midiChannel != null)
    );
  }
  return items.some(
    (item) =>
      (device.slot.usbType != null && item.usbType === device.slot.usbType) ||
      (device.slot.midiProGuitar != null && item.midiProGuitar != null) ||
      (device.slot.wiiExt != null && item.wiiExt === device.slot.wiiExt) ||
      (device.slot.ps2Cnt != null && item.ps2Cnt === device.slot.ps2Cnt) ||
      (device.slot.snesCnt != null && item.snesCnt === device.slot.snesCnt) ||
      (device.slot.joybusCnt != null && item.joybusCnt === device.slot.joybusCnt) ||
      (device.slot.bluetoothType != null && item.bluetoothType === device.slot.bluetoothType)
  );
}

export function devicesWithProfiles(
  profiles: proto.IProfile[] | null | undefined,
  output?: ProfileOutput
) {
  return new Set(
    ALL_DEVICES()
      .filter((device) => (profiles ?? []).some((profile) => reads(profile, device, output)))
      .map((device) => device.key)
  );
}

// The MIDI drum kit's profile, if there is one
export function midiDrumsProfile(profiles: proto.IProfile[] | null | undefined) {
  return (profiles ?? []).findIndex((profile) => reads(profile, MIDI_DRUMS));
}

export function hasGamepadNavigation(profile: proto.IProfile | undefined) {
  return (profile?.assignments ?? []).some((list) =>
    (list.assignments ?? []).some((item) => item.usbType === proto.SubType.Gamepad)
  );
}

// The slot id each item of a profile's rules gets, by where it is in them
function slotIdOf(profile: proto.IProfile, wanted: proto.IProfileAssignmentInfo) {
  const ids = getProfileSlotIds(profile);
  for (const [listIdx, list] of (profile.assignments ?? []).entries()) {
    const at = (list.assignments ?? []).findIndex(
      (item) => JSON.stringify(item) === JSON.stringify(wanted)
    );
    if (at !== -1) {
      return ids[listIdx][at];
    }
  }
  return 0;
}

// Only the buttons for getting around menus come from the gamepad. A drum kit's pads already act as
// the face buttons, and the rest of a gamepad has nothing to do on a drum kit.
const NAVIGATION = new Set([
  proto.GamepadButtonType.Gamepad_Start,
  proto.GamepadButtonType.Gamepad_Back,
  proto.GamepadButtonType.Gamepad_Guide,
  proto.GamepadButtonType.Gamepad_DpadUp,
  proto.GamepadButtonType.Gamepad_DpadDown,
  proto.GamepadButtonType.Gamepad_DpadLeft,
  proto.GamepadButtonType.Gamepad_DpadRight,
]);

function navigationMappings(state: ConfigState, profile: proto.IProfile) {
  const usbHost = findDeviceStatus(state, 'usbHost');
  const type = profile.opts?.deviceToEmulate ?? proto.SubType.GuitarHeroDrums;
  return getDefaultMappings(
    'usbHost',
    type,
    slotIdOf(profile, GAMEPAD),
    usbHost,
    proto.SubType.Gamepad
  ).filter(
    (mapping) =>
      mapping.mapping?.gamepadButton != null && NAVIGATION.has(mapping.mapping.gamepadButton)
  );
}

// Lets a USB gamepad do the menus for a MIDI drum kit: a rule reading both comes first, so its
// Start, Select and d-pad work while it's plugged in, and the kit's own rule still matches without it
export function addGamepadNavigation(profileIdx: number) {
  const store = useConfigStore.getState();
  const profile = store.config.profiles?.[profileIdx];
  if (!profile || hasGamepadNavigation(profile)) {
    return;
  }
  const first = profile.assignments?.[0]?.assignments ?? [];
  const withGamepad: proto.IProfile = {
    ...profile,
    assignments: [{ assignments: [...first, GAMEPAD] }, ...(profile.assignments ?? [])],
  };
  store.updateProfile(
    {
      ...withGamepad,
      mappings: [...(profile.mappings ?? []), ...navigationMappings(store, withGamepad)],
    },
    profileIdx
  );
}

// A profile reading a kind of controller from its slot, with that controller's default mappings. The
// rest comes from base, a profile that's just been added, or nothing to see what one would be like.
export function hostDeviceProfile(
  device: HostDevice,
  output: ProfileOutput = 'usb',
  base?: proto.IProfile
): proto.IProfile {
  const label = i18next.t(device.label ?? `subType.${proto.SubType[device.type]}`);
  const rule = [OUTPUTS[output], device.slot];
  const name = device.profileName ? i18next.t(device.profileName, { name: label }) : label;
  const profile: proto.IProfile = {
    ...base,
    opts: {
      uid: 0,
      faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
      ...base?.opts,
      name: truncateProfileName(
        // Told apart from the same controller's USB profile
        output !== 'usb'
          ? i18next.t('addProfiles.outputName', {
              name,
              output: i18next.t(
                output === 'wiimote'
                  ? 'addProfiles.wiimoteName'
                  : `assignments.emulation_mode.${output}`
              ),
            })
          : name
      ),
      deviceToEmulate: device.type,
      setUp: true,
    },
    assignments: [{ assignments: rule }],
  };
  const slotId = slotIdOf(profile, device.slot);
  let mappings = getDefaultMappings(
    device.defaults,
    device.type,
    slotId,
    device.defaults === 'usbHost'
      ? findDeviceStatus(useConfigStore.getState(), 'usbHost')
      : device.plugged
  );
  // Wii drum pads arrive as MIDI notes, so they go on a MIDI slot added to the rule, the same as
  // loading the defaults on the profile page does
  if (device.defaults === 'wii') {
    mappings = moveWiiDrumNotesToMidiSlot(
      [rule],
      profile.opts?.deviceSlotIdVersion ?? 0,
      slotId,
      mappings
    );
  }
  return { ...profile, mappings };
}

// Adds a profile for each kind of controller that doesn't have one yet. Returns where the first new
// one is.
export function addHostDeviceProfiles(devices: HostDevice[], output?: ProfileOutput) {
  const store = useConfigStore.getState();
  const have = devicesWithProfiles(store.config.profiles, output);
  const first = profileInsertIndex(store.config.profiles);
  const before = store.config.profiles?.[store.currentProfile];
  // The profile being edited stays selected, unless there wasn't one, as a build that only adds a
  // driver makes none. Then the first new one is, which an adapter guide's live test reads.
  const editing = before && !isPinnedProfile(before) ? store.currentProfile : first;
  for (const device of devices.filter((device) => !have.has(device.key))) {
    store.addProfile();
    const { config, currentProfile } = useConfigStore.getState();
    const added = config.profiles![currentProfile];
    store.updateProfile(hostDeviceProfile(device, output, added), currentProfile);
  }
  // New profiles go below the existing ones, so the one being edited stays where it was
  if (useConfigStore.getState().config.profiles?.[editing]) {
    useConfigStore.getState().setActiveProfile(editing.toString(), 0);
  }
  return first;
}

// Adds a profile with nothing mapped, for anything the kinds above don't cover. Returns where it is.
export function addEmptyProfile(output: ProfileOutput) {
  useConfigStore.getState().addProfile();
  const { config, currentProfile, updateProfile } = useConfigStore.getState();
  updateProfile(
    { ...config.profiles![currentProfile], assignments: [{ assignments: [OUTPUTS[output]] }] },
    currentProfile
  );
  return currentProfile;
}
