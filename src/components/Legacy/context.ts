import { createDeviceConfig, DeviceKind } from '@/components/Devices/deviceRegistry';
import { proto } from '@/components/SettingsContext/config';
import { I2CGroups, SPIGroups, UARTGroups } from '@/devices/pico/pins';
import { legacy } from './legacy';
import { LegacyWarning, LegacyWarningParam } from './warnings';

export const INT16_OFFSET = 32768;

// A converted Santroller 1 input. Old inputs were either unsigned (0 - 65535) or signed
// (-32768 - 32767), while every new input is unsigned, so `isUint` says which space the old
// calibration values for this input are in.
export interface ConvertedInput {
  input: proto.IInput;
  analog: boolean;
  isUint: boolean;
  // Mapping fields the input needs, such as the trigger for an analog to digital conversion
  mapping?: Partial<proto.IMapping>;
  // A digital input driving an axis: the old value it set while pressed. The output turns this
  // into the mapping's pressed / released values, as those depend on its calibration.
  digitalToAnalog?: { on: number; type: legacy.DigitalToAnalogType };
  // How much smaller a step of the new input is than a step of the old one, for inputs that are
  // scaled differently now (new value = old value * scale + offset). Defaults to 1.
  scale?: number;
}

// The device a combined output's children read from, eg the Wii extension a Wii combined output
// was set up for. Combined inputs (SerializedWiiInputCombined and friends) use this.
export interface CombinedSource {
  kind: string;
  deviceid: number;
}

// The children of a combined output that were enabled. Combined outputs stored this as a bitmask
// (lowest bit first) that the old configurator applied over the children's own enabled flags.
export function enabledChildren(combined: {
  outputs?: legacy.ISerializedOutput[] | null;
  childrenEnabled?: Uint8Array | null;
}): legacy.ISerializedOutput[] {
  const outputs = combined.outputs ?? [];
  const mask = combined.childrenEnabled;
  if (!mask?.length) {
    return outputs;
  }
  return outputs.filter((_, i) => i >= mask.length * 8 || (mask[i >> 3] >> (i & 7)) & 1);
}

// The range an axis was calibrated to. Like any other field, an end at 0 is missing, but with both of them
// missing there's no range to use, so it's the full one.
export function oldAxisRange(
  min: number | null | undefined,
  max: number | null | undefined,
  isUint: boolean
): [number, number] {
  if (!min && !max) {
    return isUint ? [0, 65535] : [-32767, 32767];
  }
  return [min ?? 0, max ?? 0];
}

export function busBlock(groups: Record<number, string>, pin: number | null | undefined) {
  return pin != null && pin >= 0 ? parseInt(groups[pin] ?? '0', 10) || 0 : 0;
}

// Santroller 1 left out fields that were 0, so a missing pin is GP0. Pins that weren't set are -1.
// These set the pins on a bus created by the device registry, keeping its default clock
export function setI2c(
  bus: proto.II2CDevice | null | undefined,
  sda?: number | null,
  scl?: number | null
) {
  if (!bus) {
    return;
  }
  bus.sda = sda ?? 0;
  bus.scl = scl ?? 0;
  bus.block = busBlock(I2CGroups, bus.sda);
}

export function setSpi(
  bus: proto.ISPIDevice | null | undefined,
  mosi?: number | null,
  miso?: number | null,
  sck?: number | null
) {
  if (!bus) {
    return;
  }
  bus.mosi = mosi ?? 0;
  bus.miso = miso ?? 0;
  bus.sck = sck ?? 0;
  bus.block = busBlock(SPIGroups, bus.sck >= 0 ? bus.sck : bus.mosi);
}

export function setUart(
  bus: proto.IUARTDevice | null | undefined,
  tx?: number | null,
  rx?: number | null
) {
  if (!bus) {
    return;
  }
  bus.tx = tx ?? 0;
  bus.rx = rx ?? 0;
  bus.block = busBlock(UARTGroups, bus.tx >= 0 ? bus.tx : bus.rx);
}

export class LegacyImportContext {
  readonly devices: proto.IDevice[] = [];
  readonly assignments: proto.IProfileAssignmentInfo[] = [];
  readonly mappings: proto.IMapping[] = [];
  readonly leds: proto.ILed[] = [];
  readonly warnings: LegacyWarning[] = [];
  combined?: CombinedSource;
  // The device each binding inside a combined output read from, recorded as they are converted
  readonly combinedSources = new WeakMap<legacy.ISerializedOutput, CombinedSource>();
  // The binding being converted, and the axis mapping each binding made, so a binding's LEDs can follow
  // the same calibration as its axis. trigger: calibrated from min (rather than around the centre).
  currentBinding?: legacy.ISerializedOutput;
  readonly axisMappings = new WeakMap<
    legacy.ISerializedOutput,
    { mapping: proto.IMapping; trigger: boolean }
  >();
  // Further inputs a binding's mapping is copied onto once everything is converted, for old inputs
  // that read several devices at once (eg MIDI from every source)
  readonly extraInputs = new WeakMap<proto.IInput, proto.IInput[]>();
  // Other assignments a slot also matches (eg a Classic Controller Pro for a Classic Controller
  // slot). Each one gets a copy of the assignment lists, as assignments in one list all have to match
  readonly slotAlternatives = new WeakMap<
    proto.IProfileAssignmentInfo,
    proto.IProfileAssignmentInfo[]
  >();
  // The slot each slot assignment (and its alternatives) was given while converting. Inputs use
  // these until the profile's lists are final, then move to the profile wide ids.
  readonly slotPlaceholders = new Map<
    proto.IProfileAssignmentInfo,
    { deviceKind: string; slotId: number }
  >();
  // Set once a binding that reads a controller on the USB host is converted, even if it's left out
  readsUsbHost = false;
  private readonly deviceKeys = new Map<string, number>();
  private readonly slotKeys = new Map<string, number>();
  private readonly slotCounts = new Map<string, number>();
  private nextDeviceId = 1;

  constructor(
    readonly old: legacy.SerializedConfiguration,
    readonly subType: proto.SubType,
    // Off when the USB host is only there for a controller that authenticates with the console
    readonly importUsbHostInputs = true
  ) {}

  // Adds a warning (a translation key and its params) unless the same one was already added
  warn(key: string, params?: Record<string, LegacyWarningParam>) {
    const warning: LegacyWarning = params ? { key, params } : { key };
    const json = JSON.stringify(warning);
    if (!this.warnings.some((w) => JSON.stringify(w) === json)) {
      this.warnings.push(warning);
    }
  }

  // Adds a device to the config, or returns the existing one when the same device (eg the same
  // Wii extension pins) was already added. `fill` sets up the device returned by the registry.
  addDevice<Kind extends DeviceKind>(
    kind: Kind,
    key: string,
    fill: (device: NonNullable<proto.IDevice[Kind]>) => void = () => {}
  ): number {
    const fullKey = `${kind}:${key}`;
    const existing = this.deviceKeys.get(fullKey);
    if (existing != null) {
      return existing;
    }
    const deviceid = this.nextDeviceId++;
    const device = createDeviceConfig(kind, deviceid);
    // Older configs calibrate each input on its own, so syncing would overwrite what they have
    delete device.syncCalibration;
    fill(device[kind] as NonNullable<proto.IDevice[Kind]>);
    this.devices.push(device);
    this.deviceKeys.set(fullKey, deviceid);
    return deviceid;
  }

  // Assignment based devices (USB host, Bluetooth, PSX, MIDI, Wii extensions) are referenced by
  // their slot in the profile's assignments rather than by device id.
  addSlot(
    deviceKind: string,
    key: string,
    assignment: proto.IProfileAssignmentInfo,
    alternatives: proto.IProfileAssignmentInfo[] = []
  ): number {
    const fullKey = `${deviceKind}:${key}`;
    const existing = this.slotKeys.get(fullKey);
    if (existing != null) {
      return existing;
    }
    const slotId = (this.slotCounts.get(deviceKind) ?? 0) + 1;
    this.slotCounts.set(deviceKind, slotId);
    this.slotKeys.set(fullKey, slotId);
    this.assignments.push(assignment);
    for (const item of [assignment, ...alternatives]) {
      this.slotPlaceholders.set(item, { deviceKind, slotId });
    }
    if (alternatives.length) {
      this.slotAlternatives.set(assignment, alternatives);
    }
    return slotId;
  }

  // Copies each assignment list once per alternative of the slots in it. The copies keep the
  // same order, so the slot ids stay the same across them.
  expandSlotAlternatives(lists: proto.IProfileAssignment[]): proto.IProfileAssignment[] {
    return lists.flatMap((list) => {
      let expanded: proto.IProfileAssignmentInfo[][] = [list.assignments ?? []];
      for (const [index, item] of (list.assignments ?? []).entries()) {
        const alternatives = this.slotAlternatives.get(item);
        if (alternatives) {
          expanded = expanded.flatMap((items) => [
            items,
            ...alternatives.map((alt) => items.map((x, i) => (i === index ? alt : x))),
          ]);
        }
      }
      return expanded.map((assignments) => ({ ...list, assignments }));
    });
  }
}
