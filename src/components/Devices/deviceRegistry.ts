import i18next from 'i18next';
import { matrixAllPins, switchNetworkPins } from '@/components/Devices/matrixPins';
import { proto } from '@/components/SettingsContext/config';
import { wirelessChipPins } from '@/devices/pico/pins';
import { analogPinInput } from './pinInput';

const analogPinDevice = () => ({ input: analogPinInput() });

// Every field of a device but its id, gate and calibration syncing is one of the kinds of device
export type DeviceKind = Exclude<keyof proto.IDevice, 'deviceid' | 'gate' | 'syncCalibration'>;

export type DeviceStatusSnapshot = {
  id: string;
  connected: boolean;
  device: proto.IDevice;
  wiiExtType: proto.WiiExtType;
  ps2CntType: proto.PS2ControllerType;
  snesCntType: proto.SNESControllerType;
  joybusCntType: proto.JoybusControllerType;
  usbDevices: Record<number, unknown>;
};

// The order they're listed in when adding a device
export type DeviceCategory =
  'inputs' | 'instruments' | 'controllers' | 'output' | 'lighting' | 'power' | 'virtual' | 'other';

export const DEVICE_CATEGORIES: readonly DeviceCategory[] = [
  'inputs',
  'instruments',
  'controllers',
  'output',
  'lighting',
  'power',
  'virtual',
  'other',
] as const;

export interface GroupedDevices {
  category: DeviceCategory;
  items: DeviceKind[];
}

type DeviceDefinitions = {
  [Kind in DeviceKind]: {
    category: DeviceCategory;
    create: () => NonNullable<proto.IDevice[Kind]>;
    pins?: (device: NonNullable<proto.IDevice[Kind]>) => number[];
    // Whether it's connected, for devices that can't just use `connected`. Empty to show only its
    // pins
    formatStatus?: (status: DeviceStatusSnapshot) => string;
    detail?: (device: NonNullable<proto.IDevice[Kind]>) => string;
    // What a configured one is called, for kinds that cover more than one part. Otherwise it's the
    // kind's own name.
    name?: (device: NonNullable<proto.IDevice[Kind]>) => string;
    // Whether a new one starts out syncing calibration. For parts of the controller that read a position,
    // as they're the same part in every profile. What's plugged in isn't: a slot can have a guitar in one
    // profile and a gamepad in another.
    syncCalibration?: boolean;
  };
};

const i2c = (clock: number) => ({ sda: -1, scl: -1, block: 0, clock });
const spi = (clock: number) => ({ mosi: -1, miso: -1, sck: -1, block: 0, clock });
const uart = (baudrate = 0) => ({ tx: -1, rx: -1, block: 0, baudrate });

const deviceRegistry: DeviceDefinitions = {
  accelerometer: {
    category: 'inputs',
    syncCalibration: true,
    create: () => ({ i2c: i2c(400000) }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
  },
  max1704x: {
    category: 'power',
    create: () => ({ i2c: i2c(400000) }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
  },
  xboxOneAuth: {
    category: 'output',
    create: () => ({ i2c: i2c(400000), resetPin: -1 }),
    pins: ({ i2c, resetPin }) => [
      i2c.sda,
      i2c.scl,
      ...(resetPin != null && resetPin >= 0 ? [resetPin] : []),
    ],
  },
  mpr121: {
    category: 'inputs',
    create: () => ({ i2c: i2c(400000), touchpadCount: 0, ddrPins: 0, enablePins: 0 }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
  },
  wii: {
    category: 'controllers',
    create: () => ({
      i2c: i2c(400000),
      mappingMode: proto.MappingMode.PerInput,
      turntablePollIntervalMs: 5,
    }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
    formatStatus: (status) =>
      status.wiiExtType !== proto.WiiExtType.WiiNoExtension
        ? i18next.t('connected', 'Connected')
        : i18next.t('disconnected', 'Disconnected'),
  },
  crazyGuitarNeck: {
    category: 'instruments',
    create: () => ({ i2c: i2c(100000) }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
  },
  gh5Neck: {
    category: 'instruments',
    create: () => ({ i2c: i2c(150000) }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
  },
  djhTurntable: {
    category: 'instruments',
    create: () => ({ i2c: i2c(150000), left: true, pollIntervalMs: 5 }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
  },
  bhDrum: {
    category: 'instruments',
    create: () => ({ i2c: i2c(100000) }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
  },
  midiSerial: {
    category: 'controllers',
    create: () => ({ uart: uart(31250), direction: proto.MidiSerialDirection.MidiSerialIn }),
    pins: ({ uart }) => [uart.tx, uart.rx],
  },
  infiniumFader: {
    category: 'instruments',
    syncCalibration: true,
    create: () => ({ uart: uart(31250) }),
    pins: ({ uart }) => [uart.tx, uart.rx],
  },
  usbHost: {
    category: 'controllers',
    create: () => ({
      firstPin: -1,
      enable5v: false,
      dmFirst: false,
      mappingMode: proto.MappingMode.PerInput,
    }),
    pins: ({ firstPin, secondFirstPin }) => [
      ...(firstPin >= 0 ? [firstPin, firstPin + 1] : []),
      ...(secondFirstPin != null && secondFirstPin >= 0
        ? [secondFirstPin, secondFirstPin + 1]
        : []),
    ],
    formatStatus: (status) =>
      Object.values(status.usbDevices).length
        ? i18next.t('connected', 'Connected')
        : i18next.t('disconnected', 'Disconnected'),
  },
  // A hub on GPIOs for a console, with each USB profile as its own device behind it
  usbHubOutput: {
    category: 'output',
    create: () => ({ firstPin: -1, dmFirst: false, pullupPin: -1, sharesNativePins: false }),
    pins: ({ firstPin, pullupPin, sharesNativePins }) => [
      ...(firstPin >= 0 ? [firstPin, firstPin + 1] : []),
      // Sharing the native port uses its own D+ pull-up, so a pull-up pin set before is ignored
      ...(!sharesNativePins && pullupPin != null && pullupPin >= 0 ? [pullupPin] : []),
    ],
    formatStatus: () => '',
  },
  multiplexer: {
    category: 'inputs',
    syncCalibration: true,
    create: () => ({
      s0Pin: -1,
      s1Pin: -1,
      s2Pin: -1,
      s3Pin: -1,
      inputPin: -1,
      sixteenChannel: false,
    }),
    pins: (device) => [
      device.s0Pin,
      device.s1Pin,
      device.s2Pin,
      ...(device.sixteenChannel ? [device.s3Pin] : []),
      device.inputPin,
    ],
    formatStatus: () => '',
  },
  worldTourDrum: {
    category: 'instruments',
    create: () => ({ spi: spi(500000), csPin: -1 }),
    pins: ({ spi }) => [spi.mosi, spi.miso, spi.sck],
  },
  psx: {
    category: 'controllers',
    create: () => ({
      spi: spi(500000),
      ackPin: -1,
      attPin: -1,
      mappingMode: proto.MappingMode.PerInput,
    }),
    pins: ({ spi, ackPin, attPin }) => [spi.mosi, spi.miso, spi.sck, ackPin, attPin],
    formatStatus: (status) =>
      status.ps2CntType !== proto.PS2ControllerType.PS2ControllerTypeUnknown
        ? i18next.t('connected', 'Connected')
        : i18next.t('disconnected', 'Disconnected'),
  },
  snes: {
    category: 'controllers',
    create: () => ({
      clockPin: -1,
      latchPin: -1,
      dataPin: -1,
      mappingMode: proto.MappingMode.PerInput,
    }),
    pins: ({ clockPin, latchPin, dataPin }) => [clockPin, latchPin, dataPin],
    formatStatus: (status) =>
      status.snesCntType !== proto.SNESControllerType.SNESControllerNone
        ? i18next.t('connected_with_type', {
            type: i18next.t(`snesCnt.${proto.SNESControllerType[status.snesCntType]}`),
          })
        : i18next.t('disconnected', 'Disconnected'),
  },
  joybus: {
    category: 'controllers',
    create: () => ({ dataPin: -1, mappingMode: proto.MappingMode.PerInput }),
    pins: ({ dataPin }) => [dataPin],
    formatStatus: (status) =>
      status.joybusCntType !== proto.JoybusControllerType.JoybusControllerNone
        ? i18next.t('connected_with_type', {
            type: i18next.t(`joybusCnt.${proto.JoybusControllerType[status.joybusCntType]}`),
          })
        : i18next.t('disconnected', 'Disconnected'),
  },
  wiiEmulation: {
    category: 'output',
    create: () => ({ i2c: i2c(400000) }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
  },
  psxEmulation: {
    category: 'output',
    create: () => ({
      commandPin: -1,
      attentionPin: -1,
      acknowledgePin: -1,
      dataPin: -1,
      clockPin: -1,
    }),
    pins: ({ commandPin, attentionPin, acknowledgePin, dataPin, clockPin }) => [
      commandPin,
      attentionPin,
      acknowledgePin,
      dataPin,
      clockPin,
    ],
  },
  joybusEmulation: {
    category: 'output',
    create: () => ({ dataPin: -1, console: proto.JoybusConsole.JoybusConsoleGameCube }),
    pins: ({ dataPin }) => [dataPin],
  },
  snesEmulation: {
    category: 'output',
    create: () => ({
      clockPin: -1,
      latchPin: -1,
      dataPin: -1,
      console: proto.SNESConsole.SNESConsoleSNES,
    }),
    pins: ({ clockPin, latchPin, dataPin }) => [clockPin, latchPin, dataPin],
  },
  peripheral: {
    category: 'other',
    create: () => ({ i2c: i2c(400000), address: 0x75 }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
    detail: ({ address }) => `0x${address.toString(16)}`,
  },
  crkdNeck: {
    category: 'instruments',
    create: () => ({ uart: uart() }),
    pins: ({ uart }) => [uart.tx, uart.rx],
  },
  ads1115: {
    category: 'inputs',
    syncCalibration: true,
    create: () => ({ i2c: i2c(400000), interrupt: -1 }),
    pins: ({ i2c }) => [i2c.sda, i2c.scl],
  },
  encoder: {
    category: 'inputs',
    create: () => ({ dataPin: -1 }),
    pins: ({ dataPin }) => (dataPin >= 0 ? [dataPin, dataPin + 1] : []),
    // A quadrature encoder has no way to tell if anything is wired to it
    formatStatus: () => '',
  },
  debug: {
    category: 'other',
    create: () => ({ uart: uart() }),
    pins: ({ uart }) => [uart.tx, uart.rx],
  },
  ws2812: {
    category: 'lighting',
    create: () => ({ pin: -1, count: 0, type: proto.WS2812Type.Ws2812Rgb }),
    pins: ({ pin }) => [pin],
    formatStatus: () => '',
  },
  apa102: {
    category: 'lighting',
    create: () => ({ spi: spi(12000000), count: 0, type: proto.APA102Type.Apa102Rgb }),
    pins: ({ spi }) => [spi.mosi, spi.sck],
    formatStatus: () => '',
  },
  display: {
    category: 'lighting',
    create: () => ({
      i2c: i2c(400000),
      controller: proto.DisplayController.DisplaySSD1306,
      address: 0x3c,
      height: 64,
    }),
    pins: ({ i2c, spi, dcPin, csPin, resetPin }) =>
      spi
        ? [spi.mosi, spi.sck, dcPin ?? -1, csPin ?? -1, resetPin ?? -1]
        : [i2c?.sda ?? -1, i2c?.scl ?? -1],
    detail: ({ spi, address }) =>
      spi ? 'SPI' : `0x${(address ?? 0x3c).toString(16).toUpperCase()}`,
    name: ({ controller }) =>
      i18next.t('devices.display_named', {
        controller: (proto.DisplayController[controller] ?? 'DisplaySSD1306').replace(
          /^Display/,
          ''
        ),
      }),
  },
  stp16cpc: {
    category: 'lighting',
    create: () => ({ spi: spi(500000), oe: -1, le: -1, count: 0 }),
    pins: ({ spi, le, oe }) => [spi.mosi, spi.miso, spi.sck, le, oe],
    formatStatus: () => '',
  },
  // Pads set up once for every drum layout, see drumKit.ts
  drumKit: {
    category: 'inputs',
    create: () => ({ pads: [] }),
    // A kit's pads are calibrated once for every layout, unless that's turned off
    syncCalibration: true,
    pins: ({ pads }) =>
      (pads ?? []).flatMap((pad) => (pad.input?.gpio ? [pad.input.gpio.pin] : [])),
    formatStatus: () => '',
    detail: ({ pads }) => i18next.t('drumKit.pad_count', { count: pads?.length ?? 0 }),
  },
  // One input as a device, so it can sync its calibration and be named by its pin's label
  singleInput: {
    category: 'inputs',
    create: () => analogPinDevice(),
    syncCalibration: true,
    pins: ({ input }) => (input?.gpio ? [input.gpio.pin] : []),
    // A pin is just there, so only show which one
    formatStatus: () => '',
  },
  gpioLedGroup: {
    category: 'lighting',
    create: () => ({ pins: [], analog: false }),
    pins: ({ pins }) => pins ?? [],
    formatStatus: () => '',
  },
  bt: {
    category: 'controllers',
    create: () => ({}),
    // The wireless chip's pins too, when the config says the board has it somewhere other than a Pico W does. The
    // Pico W's are left out: they're only taken while the chip is found, so they're free on a plain Pico.
    pins: (bt) => [
      ...(bt.syncPin != null && bt.syncPin >= 0 ? [bt.syncPin] : []),
      ...((bt.wirelessPins ?? proto.WirelessPins.WirelessPinsPicoW) ===
      proto.WirelessPins.WirelessPinsPicoW
        ? []
        : Object.values(wirelessChipPins(bt)).filter((pin) => pin >= 0)),
    ],
  },
  protarNeck: {
    category: 'instruments',
    create: () => ({ spi: spi(100000), attPin: -1 }),
    pins: ({ spi, attPin }) => [spi.mosi, spi.miso, spi.sck, attPin],
  },
  vtechExpander: {
    category: 'instruments',
    create: () => ({ spi: spi(10000), attPin: -1 }),
    pins: ({ spi, attPin }) => [spi.mosi, spi.miso, spi.sck, attPin],
  },
  matrix: {
    category: 'inputs',
    create: () => ({ inPins: 0, outPins: 0 }),
    pins: (matrix) => matrixAllPins(matrix),
    formatStatus: () => '',
  },
  switchNetwork: {
    category: 'inputs',
    create: () => ({ pins: 0, buttons: [] }),
    pins: (network) => switchNetworkPins(network),
    formatStatus: () => '',
  },
  crkdDrum: {
    category: 'instruments',
    create: () => ({ uart: uart() }),
    pins: ({ uart }) => [uart.tx, uart.rx],
  },
  cycle: {
    category: 'virtual',
    create: () => ({ type: proto.CycleType.slots, values: [0, 1] }),
    formatStatus: (status) => status.id,
  },
  toggle: {
    category: 'virtual',
    create: () => ({}),
    formatStatus: (status) => status.id,
  },
  dmx: {
    category: 'lighting',
    create: () => ({ pin: -1, channelCount: 1 }),
    pins: ({ pin }) => [pin],
  },
  xbox360Rf: {
    category: 'controllers',
    create: () => ({
      type: proto.Xbox360RfModuleType.Xbox360RfFat,
      dataPin: -1,
      clockPin: -1,
      syncPin: -1,
    }),
    pins: ({ dataPin, clockPin, syncPin }) => [dataPin, clockPin, syncPin ?? -1],
    formatStatus: () => '',
  },
  adcBattery: {
    category: 'power',
    // GP29 reads VSYS through the Pico's divide by 3, and 3.3V to 4.2V covers a single LiPo cell
    create: () => ({ pin: 29, dividerX1000: 3000, emptyMv: 3300, fullMv: 4200 }),
    pins: ({ pin }) => [pin],
    formatStatus: () => '',
  },
  powerManagement: {
    category: 'power',
    // Nothing is driven until a pin is picked
    create: () => ({
      heartbeatPin: -1,
      heartbeatPeriodMs: 10000,
      heartbeatPulseMs: 100,
      heartbeatTimeoutMs: 60000,
      inactivityPin: -1,
      inactivityTimeoutMs: 300000,
      inactivityPulseCount: 0,
      inactivityPulsePeriodMs: 1000,
      inactivityPulseMs: 200,
    }),
    pins: ({ heartbeatPin, inactivityPin }) =>
      [heartbeatPin ?? -1, inactivityPin ?? -1].filter((pin) => pin >= 0),
    formatStatus: () => '',
  },
};

export const deviceKinds = Object.keys(deviceRegistry) as DeviceKind[];

// Kinds whose cover art is another kind's: console outputs look like the controllers they stand in for
const SHARED_COVERS: Partial<Record<DeviceKind, string>> = {
  bt: 'bluetooth',
  usbHubOutput: 'usbHost',
  wiiEmulation: 'wii',
  psxEmulation: 'psx',
  snesEmulation: 'snes',
  joybusEmulation: 'joybus',
  switchNetwork: 'matrix',
};

export function deviceCover(kind: DeviceKind): string {
  return `covers/devices/${SHARED_COVERS[kind] ?? kind}.svg`;
}

export function getDeviceCategory(kind: DeviceKind): DeviceCategory {
  return deviceRegistry[kind].category;
}

export function getGroupedDevices(
  kinds: DeviceKind[],
  translate: (key: string) => string
): GroupedDevices[] {
  return DEVICE_CATEGORIES.map((category) => {
    const items = kinds
      .filter((kind) => deviceRegistry[kind].category === category)
      .sort((a, b) => translate(`devices.${a}`).localeCompare(translate(`devices.${b}`)));
    return { category, items };
  }).filter((group) => group.items.length > 0);
}

const nonInputDeviceKinds = new Set<DeviceKind>([
  'debug',
  'xboxOneAuth',
  'ws2812',
  'apa102',
  'stp16cpc',
  'gpioLedGroup',
  'dmx',
  'display',
  'psxEmulation',
  'wiiEmulation',
  'joybusEmulation',
  'snesEmulation',
  'xbox360Rf',
  'powerManagement',
  'adcBattery',
  'max1704x',
  'usbHubOutput',
]);
const ledDeviceKinds = new Set<DeviceKind>([
  'ws2812',
  'apa102',
  'vtechExpander',
  'stp16cpc',
  'gpioLedGroup',
  'dmx',
  'display',
  'xbox360Rf',
]);
const defaultMappingDeviceKinds = new Set<DeviceKind>([
  'crkdDrum',
  'crkdNeck',
  'wii',
  'psx',
  'snes',
  'joybus',
  'gh5Neck',
  'crazyGuitarNeck',
  'djhTurntable',
  'protarNeck',
  'midiSerial',
  'bhDrum',
  'worldTourDrum',
  'usbHost',
  'bt',
]);

export function isDeviceKind(value: string): value is DeviceKind {
  return value in deviceRegistry;
}

export function isInputDeviceKind(value: string): boolean {
  return isDeviceKind(value) && !nonInputDeviceKinds.has(value);
}

export function isLedDeviceKind(value: string): boolean {
  return isDeviceKind(value) && ledDeviceKinds.has(value);
}

export function hasDefaultMappings(value: string): boolean {
  return isDeviceKind(value) && defaultMappingDeviceKinds.has(value);
}

const singletonDeviceKinds = new Set<DeviceKind>(['bt', 'usbHost', 'usbHubOutput']);

// Kinds that can't be on the same pico as each other: a USB host and the USB hub output both need
// PIO-USB, which can only be one of them. One on a secondary pico doesn't count.
const sameChipConflicts: Partial<Record<DeviceKind, DeviceKind[]>> = {
  usbHost: ['usbHubOutput'],
  usbHubOutput: ['usbHost'],
};

// Kinds that only make sense on the main pico, not on a secondary pico (a peripheral)
const mainChipOnlyDeviceKinds = new Set<DeviceKind>(['usbHubOutput']);

export function isMainChipOnlyDeviceKind(kind: DeviceKind): boolean {
  return mainChipOnlyDeviceKinds.has(kind);
}

// The kind on this pico that keeps `kind` from being added to it, if there is one
export function conflictingDeviceKind(
  kind: DeviceKind,
  sameChipKinds: Iterable<string>
): DeviceKind | undefined {
  const conflicts = sameChipConflicts[kind] ?? [];
  for (const existing of sameChipKinds) {
    const match = conflicts.find((conflict) => conflict === existing);
    if (match) {
      return match;
    }
  }
  return undefined;
}

export function isSingletonDeviceKind(value: string): boolean {
  return isDeviceKind(value) && singletonDeviceKinds.has(value);
}

// existingKinds is every device, sameChipKinds just the ones on the pico it would be added to
export function canAddDeviceKind(
  kind: DeviceKind,
  existingKinds: Iterable<string>,
  sameChipKinds: Iterable<string> = existingKinds
): boolean {
  if (conflictingDeviceKind(kind, sameChipKinds)) {
    return false;
  }
  if (!isSingletonDeviceKind(kind)) {
    return true;
  }
  for (const existing of existingKinds) {
    if (existing === kind) {
      return false;
    }
  }
  return true;
}

export function createDeviceConfig(kind: DeviceKind, deviceid: number): proto.IDevice {
  return {
    deviceid,
    [kind]: deviceRegistry[kind].create(),
    ...(deviceRegistry[kind].syncCalibration && { syncCalibration: true }),
  } as proto.IDevice;
}

export function hasPinConfiguration(device: proto.IDevice): boolean {
  const kind = deviceKinds.find((candidate) => device[candidate] != null);
  return kind !== undefined && kind !== 'bt' && deviceRegistry[kind].pins !== undefined;
}

function resolveDevicePins<Kind extends DeviceKind>(kind: Kind, device: proto.IDevice): number[] {
  const value = device[kind];
  // Unset pins are -1, which isn't a pin anything can share
  return value ? (deviceRegistry[kind].pins?.(value) ?? []).filter((pin) => pin >= 0) : [];
}

function resolveDeviceDetail<Kind extends DeviceKind>(kind: Kind, device: proto.IDevice): string {
  const value = device[kind];
  return value ? (deviceRegistry[kind].detail?.(value) ?? '') : '';
}

export function getDevicePins(device: proto.IDevice): number[] {
  const kind = deviceKinds.find((candidate) => device[candidate] != null);
  const pins = kind ? resolveDevicePins(kind, device) : [];
  // The gate's detect pin is often shared with the other devices it picks between
  return device.gate && device.gate.pin >= 0 ? [...pins, device.gate.pin] : pins;
}

function resolveDeviceName<Kind extends DeviceKind>(
  kind: Kind,
  device: proto.IDevice
): string | undefined {
  const value = device[kind];
  return value ? deviceRegistry[kind].name?.(value) : undefined;
}

// What a configured device is called, eg "SH1107 Display" rather than the generic name for its kind
export function getDeviceName(type: string, device: proto.IDevice): string {
  const kind = deviceKinds.find((candidate) => device[candidate] != null);
  return (kind && resolveDeviceName(kind, device)) || i18next.t(`devices.${type}`);
}

export function getDeviceStatusLabel(status: DeviceStatusSnapshot): string {
  const kind = deviceKinds.find((candidate) => status.device[candidate] != null);
  const pins = getDevicePins(status.device).map((pin) => `GP${pin}`);
  const formatStatus = kind && deviceRegistry[kind].formatStatus;
  const connection = formatStatus
    ? formatStatus(status)
    : status.connected
      ? i18next.t('connected', 'Connected')
      : i18next.t('disconnected', 'Disconnected');
  const detail = kind && resolveDeviceDetail(kind, status.device);
  // Devices without pins (eg Bluetooth, on the Pico's own radio) leave them out
  return [connection, ...pins, detail].filter(Boolean).join(', ');
}
