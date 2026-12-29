import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proto } from './config';
import { stopKeepaliveTimer } from './keepaliveTimer';

const hid = vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  const target = Object.assign(new EventTarget(), { plugged: [] as unknown[] });
  Object.assign(target, { getDevices: async () => [...target.plugged] });
  vi.stubGlobal('navigator', { hid: target });
  return target;
});

const { initialConfig, useConfigStore } = await import('./SettingsContext');

function fakeDevice(serialNumber?: string) {
  const device = Object.assign(new EventTarget(), {
    serialNumber,
    opened: false,
    collections: [{ usagePage: 0xff00 }],
    open: vi.fn(async () => {
      device.opened = true;
    }),
    close: vi.fn(async () => {
      device.opened = false;
    }),
    sendFeatureReport: vi.fn(async () => undefined),
    receiveFeatureReport: vi.fn(async (id: number) => {
      const payload = proto.GetActiveProfiles.encodeDelimited({}).finish();
      return new DataView(Uint8Array.from([id, ...payload]).buffer);
    }),
  });
  return device;
}
type Fake = ReturnType<typeof fakeDevice>;

function event(type: string, device: Fake) {
  hid.dispatchEvent(Object.assign(new Event(type), { device }));
}

const HUB = 'E6614C311B7B8A2';
const OTHER = 'E6614C311B00000';

describe('a reload with another Santroller plugged in', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useConfigStore.setState({ ...initialConfig, hidDevice: undefined });
  });

  afterEach(() => {
    stopKeepaliveTimer(useConfigStore.getState().keepaliveTimeout);
    useConfigStore.setState({ ...initialConfig, hidDevice: undefined });
    vi.useRealTimers();
  });

  async function reload(hub: Fake, other: Fake) {
    hid.plugged = [hub, other];
    await useConfigStore.getState().reconnect(hub as unknown as HIDDevice);
    await vi.advanceTimersByTimeAsync(0);
    useConfigStore.setState({ waitingForReload: true, pendingSave: true });
    hub.opened = false;
    hid.plugged = [other];
    event('disconnect', hub);
    await vi.advanceTimersByTimeAsync(2000);
  }

  it.each([
    ['with serials', HUB, `${HUB}F-1`, OTHER],
    ['without serials', undefined, undefined, undefined],
  ])('waits for the one that reloaded (%s)', async (_, before, after, otherSerial) => {
    const other = fakeDevice(otherSerial);
    await reload(fakeDevice(before), other);
    expect(other.open).not.toHaveBeenCalled();
    expect(other.sendFeatureReport).not.toHaveBeenCalled();

    const returned = fakeDevice(after);
    hid.plugged = [other, returned];
    await vi.advanceTimersByTimeAsync(1000);
    expect(useConfigStore.getState().hidDevice).toBe(returned);
    expect(other.open).not.toHaveBeenCalled();
  });

  it('gives up when only the other one is left', async () => {
    const other = fakeDevice(OTHER);
    await reload(fakeDevice(HUB), other);
    // Replugging it makes it a new device
    const replugged = fakeDevice(OTHER);
    hid.plugged = [replugged];
    event('connect', replugged);
    await vi.advanceTimersByTimeAsync(10000);
    expect(replugged.open).not.toHaveBeenCalled();
    expect(useConfigStore.getState().reloadLost).toBe(true);
  });
});
