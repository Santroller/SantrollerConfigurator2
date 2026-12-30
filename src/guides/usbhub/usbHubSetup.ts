import { create } from 'zustand';
import { getDevicePins } from '@/components/Devices/deviceRegistry';
import type { PeripheralBootPins } from '@/components/Devices/peripheralUf2';
import { proto } from '@/components/SettingsContext/config';
import { ConfigState, useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { findDeviceStatus } from '../guideConfig';

// The ports the firmware's hub has
export const HUB_PORTS = 4;

// The modes the firmware runs the hub in (PioUsbHub::carries_mode). In any other, the profiles share
// the native port as they do without the hub.
export const HUB_MODES: readonly proto.ConsoleMode[] = [
  proto.ConsoleMode.ModePs3,
  proto.ConsoleMode.ModePs2OnPs3,
  proto.ConsoleMode.ModePs4,
  proto.ConsoleMode.ModeSwitch,
  proto.ConsoleMode.ModeWiiRb,
  proto.ConsoleMode.ModeOgXbox,
];

// 'native': the GPIOs are wired onto the Pico's own USB port, which finds out what console it's on.
// 'cable': a USB cable of its own, which can't, so the profiles have to force a console mode.
export type HubWiring = 'native' | 'cable';

// D+ candidates, D- is the next pin. GP14/15 are next to each other near the USB end of a Pico.
const DP_CANDIDATES = [14, 16, 18, 20, 10, 12, 26, 2, 4, 6, 8];

export function findHub(state: ConfigState) {
  return findDeviceStatus(state, 'usbHubOutput');
}

// The hub's pins, or the ones the guide would add it with
export function useHubPins() {
  const device = useConfigStore((state) => findHub(state)?.device.usbHubOutput);
  const preview = useConfigStore(pickFirstPin);
  return hubPins(device ?? { firstPin: preview, dmFirst: false });
}

export function hubPins(device?: proto.IUsbHubOutputDevice | null) {
  const first = device?.firstPin ?? -1;
  if (first < 0) {
    return { dp: -1, dm: -1 };
  }
  return device?.dmFirst ? { dp: first + 1, dm: first } : { dp: first, dm: first + 1 };
}

// Which wiring the guide shows: the hub's own once it's added, otherwise what was picked
const usePickedWiring = create<{ wiring: HubWiring; set: (wiring: HubWiring) => void }>((set) => ({
  wiring: 'native',
  set: (wiring) => set({ wiring }),
}));

export function useHubWiring(): [HubWiring, (wiring: HubWiring) => void] {
  const hub = useConfigStore(findHub);
  const picked = usePickedWiring();
  const wiring: HubWiring = hub
    ? hub.device.usbHubOutput?.sharesNativePins
      ? 'native'
      : 'cable'
    : picked.wiring;
  const setWiring = (next: HubWiring) => {
    picked.set(next);
    const store = useConfigStore.getState();
    const current = findHub(store);
    if (current?.device.usbHubOutput) {
      store.updateDevice(
        {
          deviceid: current.device.deviceid,
          usbHubOutput: { ...current.device.usbHubOutput, sharesNativePins: next === 'native' },
        },
        current.id
      );
    }
  };
  return [wiring, setWiring];
}

// The first pair of pins next to each other that nothing on this pico uses
export function pickFirstPin(state: ConfigState) {
  const taken = new Set(
    Object.values(state.deviceStatus)
      .filter((status) => !status.parentId)
      .flatMap((status) => getDevicePins(status.device))
  );
  return DP_CANDIDATES.find((pin) => !taken.has(pin) && !taken.has(pin + 1)) ?? 14;
}

/** Adds the hub to the main Pico unless there already is one */
export function ensureHubDevice(wiring: HubWiring): string {
  const store = useConfigStore.getState();
  const existing = findHub(store);
  if (existing) {
    return existing.id;
  }
  const firstPin = pickFirstPin(store);
  return store.addDevice('usbHubOutput', undefined, (device) => {
    device.usbHubOutput = {
      ...device.usbHubOutput!,
      firstPin,
      dmFirst: false,
      sharesNativePins: wiring === 'native',
    };
  });
}

// A USB host on the main Pico, which stops the hub from starting
export function hasLocalUsbHost(state: ConfigState): boolean {
  return Object.values(state.deviceStatus).some((x) => x.type === 'usbHost' && !x.parentId);
}

// A USB host on a secondary Pico. The main one can't have one alongside the hub, so controllers
// and receivers to read, and PS4 auth for the hub's controllers, are plugged in there.
export function findPeripheralUsbHost(state: ConfigState) {
  return Object.values(state.deviceStatus).find((x) => x.type === 'usbHost' && !!x.parentId);
}

export function hasPeripheralUsbHost(state: ConfigState): boolean {
  return findPeripheralUsbHost(state) !== undefined;
}

// Whether the guide sets up a secondary Pico with a USB host
export const HOST_CHOICE = 'usb-hub.usbHost';
export type HubHostChoice = 'yes' | 'no';

// D+ candidates on the secondary Pico, D- is the next pin
const SECONDARY_DP_CANDIDATES = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 26];

/** The first pair of pins on the secondary Pico that its I2C bus, ID pin and devices don't use */
export function pickSecondaryUsbHostPin(
  state: ConfigState,
  peripheralId: string,
  boot: PeripheralBootPins
) {
  const taken = new Set([
    boot.sda,
    boot.scl,
    boot.idPin,
    ...Object.values(state.deviceStatus)
      .filter((status) => status.parentId === peripheralId)
      .flatMap((status) => getDevicePins(status.device)),
  ]);
  return SECONDARY_DP_CANDIDATES.find((pin) => !taken.has(pin) && !taken.has(pin + 1)) ?? 2;
}

/** Adds a USB host to the secondary Pico unless one is already on it */
export function ensurePeripheralUsbHost(peripheralId: string, boot: PeripheralBootPins): string {
  const store = useConfigStore.getState();
  const existing = Object.values(store.deviceStatus).find(
    (status) => status.type === 'usbHost' && status.parentId === peripheralId
  );
  if (existing) {
    return existing.id;
  }
  const firstPin = pickSecondaryUsbHostPin(store, peripheralId, boot);
  return store.addDevice('usbHost', peripheralId, (device) => {
    device.usbHost!.firstPin = firstPin;
    device.usbHost!.dmFirst = false;
  });
}

export interface HubProfile {
  index: number;
  name: string;
  subtype: proto.SubType;
  // The console mode it forces, if it does
  forced?: proto.ConsoleMode;
}

// Profiles with a console rule, which are the ones that go on the hub's ports. Microphones stay on the
// native port.
export function hubProfiles(profiles: proto.IProfile[] | null | undefined): HubProfile[] {
  return (profiles ?? []).flatMap((profile, index) => {
    const consoleRules = (profile.assignments ?? []).flatMap((list) =>
      (list.assignments ?? []).flatMap((item) => (item.consoleType ? [item.consoleType] : []))
    );
    const subtype = profile.opts?.deviceToEmulate ?? proto.SubType.Gamepad;
    if (!consoleRules.length || subtype === proto.SubType.Microphone) {
      return [];
    }
    const forced = consoleRules.find((rule) => rule.forcedType)?.forcedType ?? undefined;
    return [{ index, name: profile.opts?.name || `#${index + 1}`, subtype, forced }];
  });
}

// Whether a forced mode keeps the hub from running
export function forcesNonHubMode(profile: HubProfile): boolean {
  return profile.forced != null && !HUB_MODES.includes(profile.forced);
}
