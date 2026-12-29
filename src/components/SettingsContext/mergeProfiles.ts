import {
  BusDeviceStatus,
  deviceBuses,
  findBusConflicts,
  gatesExclusive,
} from '@/components/Devices/busConflicts';
import {
  conflictingDeviceKind,
  DeviceKind,
  deviceKinds,
  getDeviceName,
  getDevicePins,
  isSingletonDeviceKind,
} from '@/components/Devices/deviceRegistry';
import { getSlotDeviceKind } from '@/components/Inputs/inputRegistry';
import { getInputSlotKind } from '@/components/Inputs/slotRemap';
import { getLabelKind, getNextLabelId, labelInProfile } from '@/components/Labels/labelRegistry';
import { proto } from './config';
import { isPinnedProfile, profileInsertIndex } from './pinnedProfiles';

// Adds profiles from an exported config to the one being edited. Profiles refer to devices by id, and
// the two configs number theirs separately, so the devices the profiles use come along with new ids,
// or are matched to the ones that are already set up for the same hardware.

export type ExistingDevices = Record<string, BusDeviceStatus>;

export type AddedDevice = {
  device: proto.IDevice;
  type: DeviceKind;
  parentId?: string;
  // Its id in the config it came from
  sourceId: number;
};

export type PinClash = { pin: number; device: string };

export type ProfileMerge = {
  // Every profile, with the new ones in place
  profiles: proto.IProfile[];
  // Where the first new one is in `profiles`, or -1 without any
  firstAdded: number;
  addedDevices: AddedDevice[];
  // Existing devices used in place of one that was set up differently
  keptDevices: string[];
  // Devices of the file that none of the profiles need, or that can't be added next to the existing ones
  skippedDevices: string[];
  guiDevices: Record<number, proto.IGuiConfig>;
  // Existing devices the new profiles use too
  sharedDeviceIds: number[];
  pinClashes: PinClash[];
};

type FlatDevice = { device: proto.IDevice; type: DeviceKind; parent?: number };

const kindOf = (device: proto.IDevice) => deviceKinds.find((kind) => device[kind] != null);

// Devices that only read inputs, so they can share pins with anything else reading them
const READER_KINDS = new Set<DeviceKind>(['singleInput', 'drumKit']);
// Inputs pick parts of these by position or id, so one that's set up differently can't stand in
const EXACT_KINDS = new Set<DeviceKind>(['singleInput', 'drumKit', 'switchNetwork']);

// Peripherals before the devices on them, and devices before the ones with inputs that read them
const mergeOrder = ({ type }: FlatDevice) =>
  type === 'peripheral' ? 0 : type === 'singleInput' ? 2 : type === 'drumKit' ? 3 : 1;

// The devices that can fill each kind of profile slot
const SLOT_SOURCES: Record<string, DeviceKind[]> = {
  wii: ['wii'],
  psx: ['psx'],
  snes: ['snes'],
  joybus: ['joybus'],
  bt: ['bt'],
  usbHost: ['usbHost', 'xbox360Rf'],
  midi: ['midiSerial', 'worldTourDrum', 'bhDrum', 'usbHost'],
};

// Returns the input with the device ids of it and the inputs inside it changed by `remap`. Slots belong
// to the profile, so inputs reading one keep its id.
function remapInput(
  input: proto.IInput,
  remap: (id: number) => number,
  visit?: (input: proto.IInput) => void
): proto.IInput {
  visit?.(input);
  if (getInputSlotKind(input) || input.midi) {
    return input;
  }
  const child = (x: proto.IInput) => remapInput(x, remap, visit);
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => {
      if (!value || typeof value !== 'object') {
        return [key, value];
      }
      const next = { ...(value as Record<string, unknown>) };
      if (typeof next.deviceid === 'number') {
        next.deviceid = remap(next.deviceid);
      }
      for (const field of ['input', 'inputReverse', 'shift']) {
        if (next[field]) {
          next[field] = child(next[field] as proto.IInput);
        }
      }
      for (const field of ['inputs', 'inputDirect']) {
        if (Array.isArray(next[field])) {
          next[field] = (next[field] as proto.IInput[]).map(child);
        }
      }
      return [key, next];
    })
  );
}

function remapProfile(
  profile: proto.IProfile,
  remap: (id: number) => number,
  visit?: (input: proto.IInput) => void
): proto.IProfile {
  const inputOf = (x: proto.IInput) => remapInput(x, remap, visit);
  const triggerOf = (x: proto.IInputActivationTrigger) => ({ ...x, input: inputOf(x.input) });
  return {
    ...profile,
    mappings: (profile.mappings ?? []).map((m) => ({ ...m, input: inputOf(m.input) })),
    standbyWake: (profile.standbyWake ?? []).map(triggerOf),
    assignments: (profile.assignments ?? []).map((list) => ({
      ...list,
      assignments: (list.assignments ?? []).map((item) => ({
        ...item,
        ...(item.input && { input: triggerOf(item.input) }),
        ...(item.inputAnyTime && { inputAnyTime: triggerOf(item.inputAnyTime) }),
        ...(item.xboxOneAuth?.trigger && {
          xboxOneAuth: { ...item.xboxOneAuth, trigger: triggerOf(item.xboxOneAuth.trigger) },
        }),
        ...(item.midiDevice?.deviceid != null && {
          midiDevice: { ...item.midiDevice, deviceid: remap(item.midiDevice.deviceid) },
        }),
      })),
    })),
    leds: (profile.leds ?? []).map((led) => {
      const device = Object.fromEntries(
        Object.entries(led.device).map(([kind, value]) => {
          if (typeof value?.deviceId !== 'number') {
            return [kind, value];
          }
          const next = { ...value, deviceId: remap(value.deviceId) };
          for (const stick of ['stickX', 'stickY']) {
            if (next[stick]) {
              next[stick] = inputOf(next[stick]);
            }
          }
          return [kind, next];
        })
      ) as proto.ILedDevice;
      const inputMapping = led.mapping.inputMapping;
      return {
        ...led,
        device,
        mapping: inputMapping
          ? {
              ...led.mapping,
              inputMapping: { ...inputMapping, input: inputOf(inputMapping.input) },
            }
          : led.mapping,
      };
    }),
  };
}

function remapDevice(
  device: proto.IDevice,
  deviceid: number,
  remap: (id: number) => number
): proto.IDevice {
  const next = { ...device, deviceid };
  if (next.singleInput) {
    next.singleInput = {
      ...next.singleInput,
      input: remapInput(next.singleInput.input, remap),
    };
  }
  if (next.drumKit) {
    next.drumKit = {
      ...next.drumKit,
      pads: next.drumKit.pads?.map((pad) => ({ ...pad, input: remapInput(pad.input, remap) })),
    };
  }
  if (next.peripheral) {
    // The devices on it are listed on their own
    next.peripheral = {
      ...next.peripheral,
      devices: [],
      inputs: next.peripheral.inputs?.map((input) => remapInput(input, remap)),
    };
  }
  return next;
}

// The ids of the devices a device's own inputs read
function deviceReferences(device: proto.IDevice): number[] {
  const ids: number[] = [];
  remapDevice(device, 0, (id) => {
    ids.push(id);
    return id;
  });
  return ids;
}

// Everything about a device's setup, besides its id and whether its calibration is synced
function deviceKey(device: proto.IDevice): string {
  return proto.Device.encode(
    proto.Device.fromObject({
      ...device,
      deviceid: 0,
      syncCalibration: null,
      ...(device.peripheral && { peripheral: { ...device.peripheral, devices: [], inputs: [] } }),
    })
  )
    .finish()
    .join();
}

const pinsWithoutGate = (device: proto.IDevice) => getDevicePins({ ...device, gate: null });

// Whether two devices of the same kind are the same hardware, just with different settings
function sameHardware(type: DeviceKind, a: proto.IDevice, b: proto.IDevice): boolean {
  if (isSingletonDeviceKind(type)) {
    return true;
  }
  const pins = pinsWithoutGate(a);
  if (EXACT_KINDS.has(type) || !pins.length || pins.join() !== pinsWithoutGate(b).join()) {
    return false;
  }
  // Several of these can be on one bus
  return (
    a.peripheral?.address === b.peripheral?.address &&
    (a.display?.address ?? 0x3c) === (b.display?.address ?? 0x3c) &&
    a.djhTurntable?.left === b.djhTurntable?.left &&
    !gatesExclusive(a.gate, b.gate)
  );
}

function flattenDevices(devices: proto.IDevice[]): FlatDevice[] {
  return devices.flatMap((device) => {
    const type = kindOf(device);
    if (!type) {
      return [];
    }
    const subDevices = (device.peripheral?.devices ?? []).flatMap((sub) => {
      const subType = kindOf(sub);
      return subType ? [{ device: sub, type: subType, parent: device.deviceid }] : [];
    });
    return [{ device, type }, ...subDevices];
  });
}

// The pins two devices would both drive. Buses they're set up to share are fine
function clashingPins(a: proto.IDevice, b: proto.IDevice): number[] {
  const otherBuses = deviceBuses(b).filter((bus) => bus.type !== 'uart');
  const shared = new Set(
    deviceBuses(a)
      .filter((bus) => otherBuses.some((x) => x.type === bus.type && x.block === bus.block))
      .flatMap((bus) => Object.values(bus.pins))
  );
  const others = pinsWithoutGate(b);
  return pinsWithoutGate(a).filter((pin) => others.includes(pin) && !shared.has(pin));
}

// The Pico's own pins a profile's inputs and LEDs use directly
function profilePins(profile: proto.IProfile): number[] {
  const pins = (profile.leds ?? []).flatMap((led) =>
    led.device.gpio ? [led.device.gpio.pin] : []
  );
  remapProfile(
    profile,
    (id) => id,
    (input) => {
      if (input.gpio) {
        pins.push(input.gpio.pin);
      }
    }
  );
  return pins.filter((pin) => pin >= 0);
}

// What a label is on, whatever it says
function labelTarget(label: proto.IGuiConfig, withText: boolean): string {
  const kind = getLabelKind(label)!;
  const value = Object.entries(label[kind]!)
    .filter(([key, x]) => x != null && key !== 'showToCustomer' && (withText || key !== 'label'))
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify([kind, value]);
}

// Why a profile of the file can't be added: there can only be one of each pinned profile
export function alreadyHasPinned(existing: proto.IProfile[], profile: proto.IProfile): boolean {
  return existing.some(
    (x) =>
      (!!profile.opts.standbyLighting && !!x.opts.standbyLighting) ||
      (!!profile.opts.globalProfile && !!x.opts.globalProfile)
  );
}

// `imported` has to have been brought up to date (see repairConfig) first
export function mergeProfiles(
  existing: {
    profiles: proto.IProfile[];
    devices: ExistingDevices;
    guiDevices: Record<number, proto.IGuiConfig>;
  },
  imported: proto.IConfig,
  // Which of the imported profiles to add, by position
  picked: number[]
): ProfileMerge {
  // Plain objects, as the parts are spread into new ones
  const source = proto.Config.toObject(proto.Config.fromObject(imported), {
    arrays: true,
  }) as proto.IConfig;
  const chosen: proto.IProfile[] = [];
  source.profiles?.forEach((profile, i) => {
    if (picked.includes(i) && !alreadyHasPinned([...existing.profiles, ...chosen], profile)) {
      chosen.push(profile);
    }
  });

  // Find the devices the profiles need: the ones they refer to, and the ones that fill their slots
  const flat = flattenDevices(source.devices ?? []);
  const byId = new Map(flat.map((x) => [x.device.deviceid, x]));
  const existingKinds = new Set(Object.values(existing.devices).map((x) => x.type));
  const needed = new Set<number>();
  const need = (id: number) => {
    const found = byId.get(id);
    if (!found || needed.has(id)) {
      return;
    }
    needed.add(id);
    if (found.parent != null) {
      need(found.parent);
    }
    deviceReferences(found.device).forEach(need);
  };
  const needKind = (kind: DeviceKind) => {
    // The slot can be filled by whichever one is already there
    if (!existingKinds.has(kind)) {
      flat.filter((x) => x.type === kind).forEach((x) => need(x.device.deviceid));
    }
  };
  for (const profile of chosen) {
    remapProfile(profile, (id) => {
      need(id);
      return id;
    });
    for (const item of (profile.assignments ?? []).flatMap((x) => x.assignments ?? [])) {
      SLOT_SOURCES[getSlotDeviceKind(item) ?? '']?.forEach(needKind);
      if (item.bluetooth != null) {
        needKind('bt');
      }
      if (item.wiiEmulation) {
        needKind('wiiEmulation');
      }
      if (item.ps2Emulation) {
        needKind('psxEmulation');
      }
      if (item.joybusEmulation) {
        needKind('joybusEmulation');
      }
      if (item.snesEmulation) {
        needKind('snesEmulation');
      }
    }
  }

  // Match them to existing devices, or give them new ids
  const ids = new Map<number, number>();
  const remap = (id: number) => ids.get(id) ?? -1;
  const taken = new Set<string>();
  const addedDevices: AddedDevice[] = [];
  const keptDevices: string[] = [];
  const skippedDevices: string[] = [];
  const all: ExistingDevices = { ...existing.devices };
  let nextId = Math.max(-1, ...Object.values(all).map((x) => x.device.deviceid)) + 1;
  for (const { device, type, parent } of [...flat].sort((a, b) => mergeOrder(a) - mergeOrder(b))) {
    const parentId = parent == null ? undefined : ids.get(parent)?.toString();
    const name = getDeviceName(type, device);
    const updated = remapDevice(device, nextId, remap);
    const key = deviceKey(updated);
    const singleton = isSingletonDeviceKind(type);
    // Two devices of the file are never the same existing one. A toggle holds a state and has no
    // settings to tell it apart by, so those are always new
    const candidates =
      type === 'toggle' || (parent != null && parentId == null)
        ? []
        : Object.entries(existing.devices)
            .filter(
              ([id, x]) =>
                x.type === type && !taken.has(id) && (singleton || x.parentId === parentId)
            )
            .sort(
              ([, a], [, b]) =>
                Number(b.device.deviceid === device.deviceid) -
                Number(a.device.deviceid === device.deviceid)
            );
    const identical = candidates.find(([, x]) => deviceKey(x.device) === key);
    const match = identical ?? candidates.find(([, x]) => sameHardware(type, x.device, updated));
    if (match) {
      taken.add(match[0]);
      ids.set(device.deviceid, match[1].device.deviceid);
      if (!identical && needed.has(device.deviceid)) {
        keptDevices.push(name);
      }
      continue;
    }
    const sameChip = Object.values(all).filter((x) => x.parentId === parentId);
    if (
      !needed.has(device.deviceid) ||
      (parent != null && parentId == null) ||
      conflictingDeviceKind(
        type,
        sameChip.map((x) => x.type)
      )
    ) {
      skippedDevices.push(name);
      continue;
    }
    ids.set(device.deviceid, nextId);
    addedDevices.push({ device: updated, type, parentId, sourceId: device.deviceid });
    all[nextId] = { type, device: updated, parentId };
    nextId += 1;
  }

  // Number the profiles after the existing ones, and put them above standby lighting and the global one
  let nextUid = Math.max(0, ...existing.profiles.map((x) => x.opts.uid)) + 1;
  const uids = new Map<number, number>();
  const added = chosen.map((profile) => {
    const uid = nextUid++;
    uids.set(profile.opts.uid, uid);
    const next = remapProfile(profile, remap);
    return { ...next, opts: { ...next.opts, uid } };
  });
  const profiles = [...existing.profiles];
  profiles.splice(profileInsertIndex(profiles), 0, ...added.filter((x) => !isPinnedProfile(x)));
  const standby = added.find((x) => x.opts.standbyLighting);
  if (standby) {
    const globalIdx = profiles.findIndex((x) => x.opts.globalProfile);
    profiles.splice(globalIdx === -1 ? profiles.length : globalIdx, 0, standby);
  }
  profiles.push(...added.filter((x) => x.opts.globalProfile && x !== standby));

  // Labels are only added for the new profiles, so they don't rename anything in the existing ones
  const guiDevices = { ...existing.guiDevices };
  for (const label of source.guiConfig ?? []) {
    const kind = getLabelKind(label);
    const newUids = [...uids].filter(([old]) => labelInProfile(label, old)).map(([, uid]) => uid);
    if (!kind || !newUids.length) {
      continue;
    }
    const value = { ...label[kind]! } as Record<string, unknown>;
    if (typeof value.deviceid === 'number') {
      if (!ids.has(value.deviceid)) {
        continue;
      }
      value.deviceid = ids.get(value.deviceid);
    }
    const id = getNextLabelId(guiDevices);
    const next = { deviceid: id, [kind]: value, profiles: newUids } as proto.IGuiConfig;
    const others = Object.entries(existing.guiDevices).filter(([, x]) => getLabelKind(x));
    // One that's shown in every profile already names it
    if (
      others.some(
        ([, x]) => !x.profiles?.length && labelTarget(x, false) === labelTarget(next, false)
      )
    ) {
      continue;
    }
    const same = others.find(([, x]) => labelTarget(x, true) === labelTarget(next, true));
    if (same) {
      const current = guiDevices[Number(same[0])];
      guiDevices[Number(same[0])] = {
        ...current,
        profiles: [...new Set([...(current.profiles ?? []), ...newUids])],
      };
    } else {
      guiDevices[id] = next;
    }
  }

  // Pins that would now be used by two things
  const clashes = new Map<string, PinClash>();
  const clash = (pin: number, status: BusDeviceStatus) => {
    const device = getDeviceName(status.type, status.device);
    clashes.set(`${pin}:${device}`, { pin, device });
  };
  const readsOnly = (type: string) => READER_KINDS.has(type as DeviceKind);
  const existingPins = new Set(existing.profiles.flatMap(profilePins));
  for (const { device, type, parentId } of addedDevices) {
    if (readsOnly(type)) {
      continue;
    }
    for (const other of Object.values(existing.devices)) {
      if (
        other.parentId === parentId &&
        !readsOnly(other.type) &&
        !gatesExclusive(device.gate, other.device.gate)
      ) {
        clashingPins(device, other.device).forEach((pin) => clash(pin, other));
      }
    }
    for (const bus of deviceBuses(device)) {
      for (const conflict of findBusConflicts(existing.devices, bus, device.gate, parentId)) {
        Object.values(bus.pins)
          .filter((pin) => pin >= 0)
          .forEach((pin) => clash(pin, existing.devices[conflict.id]));
      }
    }
    if (parentId == null) {
      pinsWithoutGate(device)
        .filter((pin) => existingPins.has(pin))
        .forEach((pin) => clash(pin, { type, device }));
    }
  }
  const newPins = new Set(added.flatMap(profilePins));
  for (const [id, status] of Object.entries(existing.devices)) {
    // A device the file has too was already sharing its pins there
    if (status.parentId == null && !readsOnly(status.type) && !taken.has(id)) {
      pinsWithoutGate(status.device)
        .filter((pin) => newPins.has(pin))
        .forEach((pin) => clash(pin, status));
    }
  }

  return {
    profiles,
    firstAdded: added.length ? profiles.indexOf(added[0]) : -1,
    addedDevices,
    keptDevices,
    skippedDevices,
    guiDevices,
    sharedDeviceIds: [...taken].map((id) => existing.devices[id].device.deviceid),
    pinClashes: [...clashes.values()].sort((a, b) => a.pin - b.pin),
  };
}
