import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proto } from '@/components/SettingsContext/config';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});

await import('@/i18n/config');
const { getProfileSlots } = await import('@/components/Inputs/inputRegistry');
const { DeviceStatus, initialConfig, useConfigStore } =
  await import('@/components/SettingsContext/SettingsContext');
const {
  addEmptyProfile,
  addGamepadNavigation,
  addHostDeviceProfiles,
  BT_DEVICES,
  devicesWithProfiles,
  hostDeviceGroups,
  isAdapter,
  MIDI_DEVICES,
  midiDrumsProfile,
  profileOutputs,
  USB_DEVICES,
  PS2_DEVICES,
  WII_DEVICES,
  wiredProfileCount,
} = await import('./hostDevicesSetup');

const AUTO: proto.IProfileAssignmentInfo = {
  consoleType: {
    consoleType: null,
    forcedType: null,
    xinputOnWindows: true,
    ps4OrPs5Mode: false,
    ps4OrPs5Auto: true,
  },
};
const GAMEPAD: proto.IProfileAssignmentInfo = { usbType: proto.SubType.Gamepad };

const profile = (
  name: string,
  type: proto.SubType,
  rule: proto.IProfileAssignmentInfo[]
): proto.IProfile => ({
  opts: {
    uid: name.length,
    name,
    faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
    deviceToEmulate: type,
  },
  assignments: [{ assignments: rule }],
  mappings: [],
  leds: [],
});

// What the build guides leave: a gamepad reading the USB port, and the MIDI DIN guide's drum kit,
// which it may have moved to another channel
const gamepad = profile('USB Controller', proto.SubType.Gamepad, [AUTO, GAMEPAD]);
const drums = profile('Drums', proto.SubType.GuitarHeroDrums, [AUTO, { midiChannel: 3 }]);
const usbHost: proto.IDevice = {
  deviceid: 1,
  usbHost: {
    firstPin: 2,
    dmFirst: false,
    enable5v: false,
    mappingMode: proto.MappingMode.PerInput,
  },
};

const profiles = () => useConfigStore.getState().config.profiles ?? [];
const device = (key: string) =>
  [...USB_DEVICES, ...MIDI_DEVICES, ...WII_DEVICES, ...PS2_DEVICES, ...BT_DEVICES].find(
    (d) => d.key === key
  )!;

describe('profiles for plugged in controllers', () => {
  beforeEach(() => {
    useConfigStore.setState({
      ...initialConfig,
      config: proto.Config.create({ profiles: [gamepad, drums], devices: [usbHost] }),
      deviceStatus: { 1: new DeviceStatus('1', 'usbHost', usbHost) },
      currentProfile: 0,
      // nothing to save to
      saveConfig: () => Promise.resolve(false),
    });
  });

  afterEach(() => {
    useConfigStore.setState({ ...initialConfig });
  });

  it('finds the kinds that already have a profile, the drum kit on any channel', () => {
    expect([...devicesWithProfiles(profiles())]).toEqual(['usb-Gamepad', 'midi-drums']);
    expect(midiDrumsProfile(profiles())).toBe(1);
  });

  it('adds a profile for each new kind, with its slot and default mappings', () => {
    addHostDeviceProfiles([
      device('usb-GuitarHeroGuitar'),
      device('usb-Gamepad'),
      device('midi-keys'),
      device('midi-pro-guitar'),
    ]);
    // The gamepad already had one
    const [, , guitar, keys, proGuitar] = profiles();
    expect(profiles()).toHaveLength(5);
    expect(guitar.opts?.deviceToEmulate).toBe(proto.SubType.GuitarHeroGuitar);
    expect(guitar.assignments).toEqual([
      { assignments: [AUTO, { usbType: proto.SubType.GuitarHeroGuitar }] },
    ]);
    expect(guitar.mappings?.length).toBeGreaterThan(0);
    expect(guitar.mappings?.every((m) => (m.input?.usbButton ?? m.input?.usbAxis) != null)).toBe(
      true
    );

    expect(keys.opts?.name).toBe('MIDI keyboard (Pro Keys)');
    expect(keys.assignments).toEqual([{ assignments: [AUTO, { midiChannel: 1 }] }]);
    expect(keys.mappings?.length).toBeGreaterThan(0);
    expect(keys.mappings?.every((m) => m.input?.midi != null)).toBe(true);

    expect(proGuitar.opts?.deviceToEmulate).toBe(proto.SubType.ProGuitarSquier);
    expect(proGuitar.mappings?.length).toBeGreaterThan(0);
    // The profile being edited stays the same
    expect(useConfigStore.getState().currentProfile).toBe(0);
  });

  it('lets a USB gamepad do the menus for the drum kit, once', () => {
    addGamepadNavigation(1);
    addGamepadNavigation(1);
    const kit = profiles()[1];
    // Kit and gamepad first, then the kit on its own
    expect(kit.assignments).toEqual([
      { assignments: [AUTO, { midiChannel: 3 }, GAMEPAD] },
      { assignments: [AUTO, { midiChannel: 3 }] },
    ]);
    const buttons = kit.mappings?.map((m) => m.mapping?.gamepadButton);
    expect(buttons).toContain(proto.GamepadButtonType.Gamepad_Start);
    expect(buttons).toContain(proto.GamepadButtonType.Gamepad_DpadUp);
    // Only menu buttons, read from the gamepad
    expect(buttons).not.toContain(proto.GamepadButtonType.Gamepad_A);
    expect(kit.mappings?.every((m) => m.input?.usbButton != null)).toBe(true);
  });

  it('adds profiles for adapter controllers, mapped for the kind ticked', () => {
    const wiiGuitar = { wiiExt: proto.WiiExtType.WiiGuitarHeroGuitar };
    // The Wii adapter guide has set up the guitar
    useConfigStore.setState({
      config: proto.Config.create({
        profiles: [profile('Guitar', proto.SubType.GuitarHeroGuitar, [AUTO, wiiGuitar])],
      }),
    });
    expect(devicesWithProfiles(profiles()).has('wii-WiiGuitarHeroGuitar')).toBe(true);

    addHostDeviceProfiles([
      device('wii-WiiGuitarHeroGuitar'),
      device('wii-WiiGuitarHeroDrums'),
      device('ps2-PS2ControllerTypeDualshock2'),
    ]);
    const [, drums, dualshock] = profiles();
    expect(profiles()).toHaveLength(3);
    expect(drums.opts?.name).toBe('Wii Guitar Hero Drums');
    // Its pads arrive as MIDI notes, so the rule gets a MIDI slot for them
    expect(drums.assignments?.[0].assignments).toContainEqual({ midiChannel: 10 });
    expect(drums.mappings?.some((m) => m.input?.midi != null)).toBe(true);
    expect(drums.mappings?.some((m) => m.input?.wiiButton != null)).toBe(true);

    expect(dualshock.opts?.name).toBe('PS2 DualShock 2');
    expect(dualshock.opts?.deviceToEmulate).toBe(proto.SubType.Gamepad);
    expect(dualshock.mappings?.length).toBeGreaterThan(0);
    expect(dualshock.mappings?.every((m) => m.input?.ps2Button ?? m.input?.ps2Axis)).toBeTruthy();
  });

  it('selects the first new profile when there was none, for the adapter guide to test', () => {
    // An adapter build only adds the driver, so there's no profile yet
    useConfigStore.setState({ config: proto.Config.create({ profiles: [] }), currentProfile: 0 });
    addHostDeviceProfiles([device('wii-WiiGuitarHeroGuitar'), device('wii-WiiNunchuk')]);
    expect(profiles().map((p) => p.opts?.name)).toEqual(['Wii Guitar Hero Guitar', 'Wii Nunchuk']);
    expect(useConfigStore.getState().currentProfile).toBe(0);
  });

  it('adds profiles for Bluetooth controllers, read by the kind they report', () => {
    useConfigStore.setState({ config: proto.Config.create({ profiles: [] }), currentProfile: 0 });
    addHostDeviceProfiles([device('bt-GuitarHeroGuitar')]);
    const [guitar] = profiles();
    expect(guitar.opts?.name).toBe('Bluetooth Guitar Hero Guitar');
    expect(guitar.assignments).toEqual([
      { assignments: [AUTO, { bluetoothType: proto.SubType.GuitarHeroGuitar }] },
    ]);
    expect(guitar.mappings?.length).toBeGreaterThan(0);
    expect(guitar.mappings?.every((m) => (m.input?.btButton ?? m.input?.btAxis) != null)).toBe(
      true
    );
    expect(devicesWithProfiles(profiles()).has('bt-GuitarHeroGuitar')).toBe(true);
  });

  it('offers what the devices that are set up can read, and always the board itself', () => {
    const keys = (types: string[]) => hostDeviceGroups(types).map((group) => group.key);
    expect(keys([])).toEqual(['wired']);
    expect(keys(['wii', 'bt'])).toEqual(['wii', 'bluetooth', 'wired']);
    // MIDI over either is one group, as a kit gets one profile
    expect(keys(['usbHost', 'midiSerial'])).toEqual(['usb', 'usbAudio', 'midi', 'wired']);
    expect(profileOutputs([])).toEqual(['usb']);
    expect(profileOutputs(['bt', 'psxEmulation'])).toEqual(['usb', 'bluetooth', 'wiimote', 'ps2']);
  });

  it('tells an adapter from a wired controller with a port on it', () => {
    const wired = profile('Guitar', proto.SubType.GuitarHeroGuitar, [AUTO, { localInputs: {} }]);
    const noRule = profile('Old guitar', proto.SubType.GuitarHeroGuitar, [AUTO]);
    const standby = profile('Standby', proto.SubType.Gamepad, [AUTO]);
    standby.opts!.standbyLighting = true;

    expect(isAdapter(['usbHost'], [gamepad])).toBe(true);
    expect(isAdapter(['midiSerial'], [drums])).toBe(true);
    expect(isAdapter(['usbHost'], [gamepad, standby])).toBe(true);
    expect(isAdapter(['bt'], [gamepad])).toBe(true);
    // A USB port for a dongle, or a second profile for a pad
    expect(isAdapter(['usbHost'], [wired])).toBe(false);
    expect(isAdapter(['usbHost'], [gamepad, wired])).toBe(false);
    expect(isAdapter(['usbHost'], [noRule])).toBe(false);
    // A wired kit read over MIDI, and a guitar with a neck that has no profile for it yet
    expect(isAdapter(['worldTourDrum'], [drums])).toBe(false);
    expect(isAdapter(['usbHost', 'gh5Neck'], [gamepad])).toBe(false);
    // Nothing to go by but what's been added
    expect(isAdapter(['wii'], [])).toBe(true);
    expect(isAdapter(['bt'], [])).toBe(false);
    expect(isAdapter([], [])).toBe(false);
    expect(isAdapter([], [gamepad])).toBe(false);
  });

  it.each(['wiimote', 'wii'] as const)('only offers what the Wii has for %s', (output) => {
    const groups = hostDeviceGroups(['usbHost', 'psx', 'snes'], output);
    // Nothing a microphone could be, so its group goes
    expect(groups.map((group) => group.key)).toEqual([
      'usb',
      'midiOverUsb',
      'ps2',
      'snes',
      'wired',
    ]);
    expect(groups[0].devices.map((device) => proto.SubType[device.type])).toEqual([
      'GuitarHeroGuitar',
      'GuitarHeroDrums',
      'DjHeroTurntable',
      'Gamepad',
    ]);
    expect(groups[1].devices.map((device) => device.key)).toEqual(['midi-drums']);
  });

  it('only leaves kinds unmapped that are passed straight through', () => {
    const passedOn = ['Microphone', 'Skylanders', 'DisneyInfinity', 'LegoDimensions'];
    for (const group of hostDeviceGroups([
      'usbHost',
      'midiSerial',
      'wii',
      'psx',
      'snes',
      'joybus',
      'bt',
    ])) {
      for (const device of group.devices) {
        useConfigStore.setState({ config: proto.Config.create({ devices: [usbHost] }) });
        addHostDeviceProfiles([device]);
        const added = profiles()[0];
        expect(added.opts.deviceToEmulate, device.key).toBe(device.type);
        expect(devicesWithProfiles([added]).has(device.key), device.key).toBe(
          device.defaults !== 'gpio'
        );
        expect(!added.mappings?.length, device.key).toBe(
          passedOn.includes(proto.SubType[device.type])
        );
      }
    }
  });

  it('adds a wired profile that claims the pins', () => {
    const wired = hostDeviceGroups([]).at(-1)!.devices[0];
    expect(wiredProfileCount(profiles(), 'usb')).toBe(0);
    const idx = addHostDeviceProfiles([wired], 'usb');
    expect(idx).toBe(2);
    expect(profiles()[idx].assignments).toEqual([{ assignments: [AUTO, { localInputs: {} }] }]);
    expect(wiredProfileCount(profiles(), 'usb')).toBe(1);
    expect(wiredProfileCount(profiles(), 'bluetooth')).toBe(0);
  });

  it('gives a controller a profile for each output', () => {
    expect(devicesWithProfiles(profiles(), 'usb').has('usb-Gamepad')).toBe(true);
    expect(devicesWithProfiles(profiles(), 'bluetooth').has('usb-Gamepad')).toBe(false);
    const idx = addHostDeviceProfiles([device('usb-Gamepad')], 'bluetooth');
    expect(profiles()[idx].opts.name).toBe('Gamepad (Bluetooth)');
    expect(profiles()[idx].assignments?.[0].assignments).toEqual([
      { bluetooth: proto.BluetoothMode.BTStandard },
      GAMEPAD,
    ]);
    expect(devicesWithProfiles(profiles(), 'bluetooth').has('usb-Gamepad')).toBe(true);
    // A Wii Remote is separate from a Bluetooth gamepad
    expect(devicesWithProfiles(profiles(), 'wiimote').has('usb-Gamepad')).toBe(false);
    const wiimote = addHostDeviceProfiles([device('usb-Gamepad')], 'wiimote');
    expect(profiles()[wiimote].opts.name).toBe('Gamepad (Wii Remote)');
    expect(profiles()[wiimote].assignments?.[0].assignments).toEqual([
      { bluetooth: proto.BluetoothMode.BTWiimote },
      GAMEPAD,
    ]);
    expect(devicesWithProfiles(profiles(), 'wiimote').has('usb-Gamepad')).toBe(true);
  });

  it('adds an empty profile for an output', () => {
    const idx = addEmptyProfile('ps2');
    expect(profiles()[idx].mappings).toEqual([]);
    expect(profiles()[idx].assignments).toEqual([{ assignments: [{ ps2Emulation: {} }] }]);
  });

  it("loads a slot's defaults for its own controller, whatever is plugged in", () => {
    const joybus: proto.IDevice = {
      deviceid: 1,
      joybus: { dataPin: 3, mappingMode: proto.MappingMode.PerInput },
    };
    const status = new DeviceStatus('1', 'joybus', joybus);
    status.joybusCntType = proto.JoybusControllerType.JoybusControllerGameCube;
    const n64 = { joybusCnt: proto.JoybusControllerType.JoybusControllerN64 };
    useConfigStore.setState({
      config: proto.Config.create({
        profiles: [profile('N64', proto.SubType.Gamepad, [AUTO, n64])],
        devices: [joybus],
      }),
      deviceStatus: { 1: status },
    });
    useConfigStore.getState().loadDefaults(getProfileSlots(profiles()[0])[0]);
    const buttons = profiles()[0].mappings!.map((m) => m.input.joybusButton?.button);
    expect(buttons).toContain(proto.JoybusButtonType.JoybusButtonZ);
    expect(buttons).not.toContain(proto.JoybusButtonType.JoybusButtonX);
  });
});
