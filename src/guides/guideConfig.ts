import { DeviceKind } from '@/components/Devices/deviceRegistry';
import { getSlotDeviceKind } from '@/components/Inputs/inputRegistry';
import { proto } from '@/components/SettingsContext/config';
import { ConfigState, useConfigStore } from '@/components/SettingsContext/SettingsContext';

// config.devices is only rebuilt on connect, so guides read live devices from deviceStatus
export function findDeviceStatus(state: ConfigState, kind: keyof proto.IDevice) {
  return Object.values(state.deviceStatus).find((d) => d.device[kind] != null);
}

const defaultConsoleAssignment: proto.IProfileAssignmentInfo = {
  consoleType: {
    consoleType: null,
    forcedType: null,
    xinputOnWindows: true,
    ps4OrPs5Mode: false,
    ps4OrPs5Auto: true,
  },
};

/**
 * Adapter style devices (Wii extensions, PS2 controllers, USB host) only drive a profile once it
 * has a slot for them, so this adds one to the active profile (the same list the Inputs page's
 * adapter presets build) and loads the device's default mappings into that slot.
 * Does nothing when the profile already has a slot for that kind of device, so the defaults are
 * never loaded twice.
 */
export function assignDeviceToProfile(deviceId: string, slot: proto.IProfileAssignmentInfo) {
  const store = useConfigStore.getState();
  const profileIdx = store.currentProfile;
  const profile = store.config.profiles?.[profileIdx];
  const kind = getSlotDeviceKind(slot);
  if (!profile || !kind) {
    return;
  }
  const lists = profile.assignments ?? [];
  const hasSlot = lists.some((list) =>
    (list.assignments ?? []).some((item) => getSlotDeviceKind(item) === kind)
  );
  if (hasSlot) {
    return;
  }
  // Extend a plain console list rather than adding a second list that would match without the
  // device connected
  const consoleOnly = lists.findIndex((list) =>
    (list.assignments ?? []).every((item) => item.consoleType != null)
  );
  const assignments =
    consoleOnly === -1
      ? [...lists, { assignments: [defaultConsoleAssignment, slot] }]
      : lists.map((list, i) =>
          i === consoleOnly
            ? {
                ...list,
                assignments: [
                  ...(list.assignments?.length ? list.assignments : [defaultConsoleAssignment]),
                  slot,
                ],
              }
            : list
        );
  store.updateProfile({ ...profile, assignments }, profileIdx);
  const status = useConfigStore.getState().deviceStatus[deviceId];
  if (status) {
    useConfigStore.getState().loadDefaults(status);
  }
}

// A driver a guide turns on, and the pins it's wired to there
export interface GuideDriver {
  kind: keyof proto.IDevice;
  // The pins it can't work without
  pins: (device: proto.IDevice) => (number | null | undefined)[];
  // Puts it on the guide's pins
  wire: (device: proto.IDevice) => void;
}

const hasPins = (driver: GuideDriver, device: proto.IDevice) =>
  driver.pins(device).every((pin) => pin != null && pin >= 0);

// The driver once it's on and has its pins. One added on the Devices page has none until they're picked.
export function findDriver(state: ConfigState, driver: GuideDriver) {
  const status = findDeviceStatus(state, driver.kind);
  return status && hasPins(driver, status.device) ? status : undefined;
}

// Turns a driver on with the guide's pins, or puts one that's missing any on them. Returns its id.
export function ensureDriver(driver: GuideDriver): string {
  const store = useConfigStore.getState();
  const existing = findDeviceStatus(store, driver.kind);
  if (!existing) {
    return store.addDevice(driver.kind as DeviceKind, undefined, driver.wire);
  }
  if (!hasPins(driver, existing.device)) {
    const device = structuredClone(existing.device);
    driver.wire(device);
    store.updateDevice(device, existing.id);
  }
  return existing.id;
}
