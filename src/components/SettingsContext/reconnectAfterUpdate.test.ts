import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proto } from './config';
import { stopKeepaliveTimer } from './keepaliveTimer';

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

// A radio firmware area image with a table of contents for content version 2
function radioImage() {
  const bytes = new Uint8Array(8192).fill(0xff);
  const toc = new DataView(bytes.buffer, bytes.length - 4096, 32);
  toc.setUint32(0, 0x57465253, true);
  toc.setUint16(4, 1, true);
  toc.setUint32(8, 2, true);
  toc.setUint32(12, bytes.length, true);
  return bytes;
}

// The firmware before an update kept the CYW43 bluetooth firmware in the app, so it reported its radio
// area as complete. The updated one needs it in the area, and the reconnect after the update is where
// the tool has to notice
describe('reconnecting after a firmware update', () => {
  const receiveFeatureReport = vi.fn<HIDDevice['receiveFeatureReport']>();
  const sendFeatureReport = vi.fn<HIDDevice['sendFeatureReport']>();
  const device: Partial<HIDDevice> = {
    opened: true,
    addEventListener: vi.fn(),
    receiveFeatureReport,
    sendFeatureReport,
  };
  const radioFirmwareUpdate = vi.fn<() => Promise<void>>();

  function deviceReports(
    info: Pick<proto.IConfigInfo, 'missingStaticFirmware' | 'radioFirmwareVersion'>
  ) {
    receiveFeatureReport.mockImplementation(async (id) => {
      switch (id) {
        case proto.ReportId.ReportIdGetVersion: {
          const version = new Uint8Array(14);
          version.set(new TextEncoder().encode('newbuild\0'));
          new DataView(version.buffer).setUint32(10, 3700, true);
          return featureReport(id, version);
        }
        case proto.ReportId.ReportIdGetActiveProfiles:
          return featureReport(id, proto.GetActiveProfiles.encodeDelimited({}).finish());
        case proto.ReportId.ReportIdConfigInfo:
          return featureReport(
            id,
            proto.ConfigInfo.encode({
              dataSize: 0,
              mainSize: 0,
              auxSize: 0,
              dataCrc: 0,
              magic: 0x53414e54,
              ...info,
            }).finish()
          );
        default:
          throw new Error(`Unexpected report ${id}`);
      }
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    sendFeatureReport.mockResolvedValue(undefined);
    radioFirmwareUpdate.mockResolvedValue(undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.startsWith('santroller_radio.bin')) {
          return { ok: true, bytes: async () => radioImage() };
        }
        return { ok: true, text: async () => (url === 'commit.build' ? '3700' : 'newbuild') };
      })
    );
    // What the firmware being replaced reported
    useConfigStore.setState({
      ...initialConfig,
      type: 'pico_w_compat',
      applyingUpdate: true,
      updating: true,
      latest: false,
      missingStaticFirmware: false,
      radioFirmwareVersion: 1,
      bundledRadioFirmwareVersion: 2,
      radioFirmwareUpdate,
    });
  });

  afterEach(() => {
    stopKeepaliveTimer(useConfigStore.getState().keepaliveTimeout);
    vi.unstubAllGlobals();
    useConfigStore.setState({ ...initialConfig });
  });

  it('reads what the new firmware is missing and installs the radio firmware', async () => {
    deviceReports({ missingStaticFirmware: true, radioFirmwareVersion: 1 });

    await useConfigStore.getState().reconnect(device as HIDDevice);

    const state = useConfigStore.getState();
    expect(state.latest).toBe(true);
    expect(state.missingStaticFirmware).toBe(true);
    expect(state.radioFirmwareVersion).toBe(1);
    expect(state.bundledRadioFirmwareVersion).toBe(2);
    expect(radioFirmwareUpdate).toHaveBeenCalledOnce();
  });

  it('leaves a radio area that is already current alone', async () => {
    deviceReports({ missingStaticFirmware: false, radioFirmwareVersion: 2 });

    await useConfigStore.getState().reconnect(device as HIDDevice);

    expect(useConfigStore.getState().radioFirmwareVersion).toBe(2);
    expect(radioFirmwareUpdate).not.toHaveBeenCalled();
  });

  it("doesn't touch the radio area when the update didn't apply", async () => {
    deviceReports({ missingStaticFirmware: true, radioFirmwareVersion: 1 });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, text: async () => 'otherbld' }))
    );

    await useConfigStore.getState().reconnect(device as HIDDevice);

    expect(useConfigStore.getState().updateError).toBe('notApplied');
    expect(radioFirmwareUpdate).not.toHaveBeenCalled();
  });
});
