import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proto } from './config';
import { stopKeepaliveTimer } from './keepaliveTimer';
import { crc32 } from './sellerBranding';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const { initialConfig, useConfigStore } = await import('./SettingsContext');

function featureReport(id: number, payload: Uint8Array) {
  const bytes = new Uint8Array(payload.length + 1);
  bytes[0] = id;
  bytes.set(payload, 1);
  return new DataView(bytes.buffer);
}

// A profile from before ProfileOpts, when field 1 of a profile was its uid
const OLD_CONFIG = new Uint8Array([0x1a, 9, 0x08, 1, 0x10, 0, 0x2a, 1, 0x41, 0x30, 1]);

describe('connecting to a controller with a config that does not decode', () => {
  const receiveFeatureReport = vi.fn<HIDDevice['receiveFeatureReport']>();
  const sendFeatureReport = vi.fn<HIDDevice['sendFeatureReport']>();
  const device = {
    opened: true,
    addEventListener: vi.fn(),
    receiveFeatureReport,
    sendFeatureReport,
  } as Partial<HIDDevice> as HIDDevice;
  let crc: number;

  const sent = (id: number) => sendFeatureReport.mock.calls.filter((call) => call[0] === id);

  beforeEach(() => {
    vi.clearAllMocks();
    crc = crc32(OLD_CONFIG);
    sendFeatureReport.mockResolvedValue(undefined);
    receiveFeatureReport.mockImplementation(async (id) => {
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
              dataSize: OLD_CONFIG.length,
              mainSize: OLD_CONFIG.length,
              auxSize: 0,
              dataCrc: crc | 0,
              magic: 0xd2f1e365 | 0,
              configChunkSize: 63,
            }).finish()
          );
        case proto.ReportId.ReportIdConfig:
          return featureReport(id, OLD_CONFIG);
        default:
          throw new Error(`Unexpected report ${id}`);
      }
    });
    vi.stubGlobal('document', { title: '' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        text: async () => (url === 'commit.build' ? '3700' : 'newbuild'),
      }))
    );
    useConfigStore.setState({ ...initialConfig });
  });

  afterEach(() => {
    stopKeepaliveTimer(useConfigStore.getState().keepaliveTimeout);
    vi.unstubAllGlobals();
    useConfigStore.setState({ ...initialConfig });
  });

  it('keeps the bytes and what the board is, and sends nothing', async () => {
    await useConfigStore.getState().connectDevice(device);

    const state = useConfigStore.getState();
    expect(state.configLoadError).toBe('failed');
    expect(state.configLoadErrorMessage).toBe("missing required 'uid'");
    expect(state.unreadableConfig?.main).toEqual(OLD_CONFIG);
    expect(state.unreadableConfig?.savedMain).toEqual(OLD_CONFIG);
    expect(state.type).toBe('pico2_w_compat');
    expect(sent(proto.ReportId.ReportIdConfig)).toHaveLength(0);
  });

  it('can be factory reset, and saved from there', async () => {
    await useConfigStore.getState().connectDevice(device);
    await useConfigStore.getState().factoryReset();

    let state = useConfigStore.getState();
    expect(state.configLoadError).toBeNull();
    expect(state.unreadableConfig).toBeNull();
    expect(state.configModified).toBe(true);
    expect(state.type).toBe('pico2_w_compat');
    expect(state.config.profiles).toEqual([]);
    expect(sent(proto.ReportId.ReportIdLoaded)).toHaveLength(1);

    await state.commitConfig();
    state = useConfigStore.getState();
    expect(sent(proto.ReportId.ReportIdConfig).length).toBeGreaterThan(0);
    expect(proto.Config.decode(state.savedConfig).profiles).toEqual([]);
  });

  it("isn't replaceable when the config never arrived intact", async () => {
    crc += 1;
    await useConfigStore.getState().connectDevice(device);

    const state = useConfigStore.getState();
    expect(state.configLoadError).toBe('failed');
    expect(state.unreadableConfig).toBeNull();
  });
});
