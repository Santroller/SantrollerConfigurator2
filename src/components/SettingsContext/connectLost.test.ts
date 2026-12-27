import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proto } from './config';
import { stopKeepaliveTimer } from './keepaliveTimer';
import { crc32 } from './sellerBranding';

const hid = vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  const target = new EventTarget();
  vi.stubGlobal('navigator', { hid: target });
  return target;
});

const { initialConfig, useConfigStore } = await import('./SettingsContext');

const CONFIG = proto.Config.encode(proto.Config.create({ profiles: [] })).finish();

function featureReport(id: number, payload: Uint8Array) {
  const bytes = new Uint8Array(payload.length + 1);
  bytes[0] = id;
  bytes.set(payload, 1);
  return new DataView(bytes.buffer);
}

function fakeDevice(loseOn?: number, closes = true) {
  let lost = false;
  // A class instance like the real ones, as the store freezes plain objects
  const device = Object.assign(new EventTarget(), {
    opened: false,
    collections: [{ usagePage: 0xff00 }],
    open: vi.fn(async () => {
      device.opened = true;
    }),
    close: vi.fn(async () => {
      device.opened = false;
    }),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    sendFeatureReport: vi.fn(async () => undefined),
    receiveFeatureReport: vi.fn(async (id: number) => {
      if (lost || id === loseOn) {
        lost = true;
        // the error gets here just before the disconnect does
        if (closes) {
          setTimeout(() => {
            device.opened = false;
          }, 10);
        }
        throw new Error('The device is not open');
      }
      switch (id) {
        case proto.ReportId.ReportIdGetVersion: {
          const version = new Uint8Array(14);
          version.set(new TextEncoder().encode('newbuild\0'));
          new DataView(version.buffer).setUint32(10, 3700, true);
          return featureReport(id, version);
        }
        case proto.ReportId.ReportIdGetType:
          return featureReport(id, new TextEncoder().encode('pico2_w_compat\0'));
        case proto.ReportId.ReportIdGetActiveProfiles:
          return featureReport(id, proto.GetActiveProfiles.encodeDelimited({}).finish());
        case proto.ReportId.ReportIdConfigInfo:
        case proto.ReportId.ReportIdConfigInfoSaved:
          return featureReport(
            id,
            proto.ConfigInfo.encode({
              dataSize: CONFIG.length,
              mainSize: CONFIG.length,
              auxSize: 0,
              dataCrc: crc32(CONFIG) | 0,
              magic: 0xd2f1e365 | 0,
              configChunkSize: 63,
            }).finish()
          );
        default:
          return featureReport(id, CONFIG);
      }
    }),
  });
  return device;
}

const asHid = (device: ReturnType<typeof fakeDevice>) => device as unknown as HIDDevice;
const arrive = (device: ReturnType<typeof fakeDevice>) =>
  hid.dispatchEvent(Object.assign(new Event('connect'), { device }));

describe('a controller that drops off while its config is being read', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', { title: '' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        text: async () => (url === 'commit.build' ? '3700' : 'newbuild'),
      }))
    );
    useConfigStore.setState({ ...initialConfig, hidDevice: undefined });
  });

  afterEach(() => {
    stopKeepaliveTimer(useConfigStore.getState().keepaliveTimeout);
    vi.useRealTimers();
    useConfigStore.setState({ ...initialConfig, hidDevice: undefined });
  });

  it.each([proto.ReportId.ReportIdConfigInfo, proto.ReportId.ReportIdGetVersion])(
    'reads it again once it comes back (lost on report %i)',
    async (report) => {
      const returned = fakeDevice();
      const connecting = useConfigStore.getState().connectDevice(asHid(fakeDevice(report)));
      await vi.advanceTimersByTimeAsync(500);
      expect(useConfigStore.getState().connected).toBe(false);
      arrive(returned);
      await vi.advanceTimersByTimeAsync(500);
      await connecting;

      const state = useConfigStore.getState();
      expect(state.configLoadError).toBeNull();
      expect(state.connected).toBe(true);
      expect(returned.open).toHaveBeenCalledTimes(1);
      expect(returned.receiveFeatureReport).toHaveBeenCalledWith(proto.ReportId.ReportIdConfigInfo);
    }
  );

  it('ends up disconnected when it never comes back', async () => {
    const connecting = useConfigStore
      .getState()
      .connectDevice(asHid(fakeDevice(proto.ReportId.ReportIdConfigInfo)));
    await vi.advanceTimersByTimeAsync(11000);
    await connecting;

    const state = useConfigStore.getState();
    expect(state.connected).toBe(false);
    expect(state.hidDevice).toBeUndefined();
    expect(state.reloadLost).toBe(true);
  });

  it('still shows the error when the controller is there', async () => {
    const connecting = useConfigStore
      .getState()
      .connectDevice(asHid(fakeDevice(proto.ReportId.ReportIdConfigInfo, false)));
    await vi.advanceTimersByTimeAsync(500);
    await connecting;

    expect(useConfigStore.getState().configLoadError).toBe('failed');
  });
});
