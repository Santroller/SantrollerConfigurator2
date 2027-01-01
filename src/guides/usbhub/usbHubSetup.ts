import { create } from 'zustand';
import { getDevicePins } from '@/components/Devices/deviceRegistry';
import type { PeripheralBootPins } from '@/components/Devices/peripheralUf2';
import { proto } from '@/components/SettingsContext/config';
import { ConfigState, useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { ensureDriver, findDeviceStatus, findDriver, GuideDriver } from '../guideConfig';

// The ports the firmware's hub has
export const HUB_PORTS = 4;

// 'native': the GPIOs are wired onto the Pico's own USB port, which finds out what console it's on.
// 'cable': a USB cable of its own, which can't, so the profiles have to force a console mode.
export type HubWiring = 'native' | 'cable';

// D+ candidates, D- is the next pin. GP14/15 are next to each other near the USB end of a Pico.
const DP_CANDIDATES = [14, 16, 18, 20, 10, 12, 26, 2, 4, 6, 8];

export function findHub(state: ConfigState) {
  return findDeviceStatus(state, 'usbHubOutput');
}

const HUB_DRIVER: GuideDriver = {
  kind: 'usbHubOutput',
  pins: ({ usbHubOutput }) => [usbHubOutput?.firstPin],
  wire: (device) => {
    device.usbHubOutput!.firstPin = pickFirstPin(useConfigStore.getState());
    device.usbHubOutput!.dmFirst = false;
  },
};

// The hub once it has its pins, which it can't start without
export const findWiredHub = (state: ConfigState) => findDriver(state, HUB_DRIVER);

// The hub's pins, or the ones the guide would add it with
export function useHubPins() {
  const device = useConfigStore((state) => findWiredHub(state)?.device.usbHubOutput);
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

/** Adds the hub to the main Pico, or gives one without its pins some */
export function ensureHubDevice(wiring: HubWiring): string {
  return ensureDriver({
    ...HUB_DRIVER,
    wire: (device) => {
      HUB_DRIVER.wire(device);
      device.usbHubOutput!.sharesNativePins = wiring === 'native';
    },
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
  const firstPin = pickSecondaryUsbHostPin(store, peripheralId, boot);
  if (existing) {
    if ((existing.device.usbHost?.firstPin ?? -1) < 0) {
      const device = structuredClone(existing.device);
      Object.assign(device.usbHost!, { firstPin, dmFirst: false });
      store.updateDevice(device, existing.id);
    }
    return existing.id;
  }
  return store.addDevice('usbHost', peripheralId, (device) => {
    device.usbHost!.firstPin = firstPin;
    device.usbHost!.dmFirst = false;
  });
}
