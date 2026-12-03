import { readFileSync } from 'fs';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BuilderDeviceConfig, BuilderToolConfig } from '@/components/Legacy/builderConfig';
import { proto } from './config';
import { stopKeepaliveTimer } from './keepaliveTimer';

const resizeSellerLogo = vi.fn<(file: File) => Promise<Uint8Array>>();
const resizeSellerFavicon = vi.fn<(file: File) => Promise<Uint8Array>>();

vi.mock('./sellerLogo', () => ({
  resizeSellerLogo: (file: File) => resizeSellerLogo(file),
  resizeSellerFavicon: (file: File) => resizeSellerFavicon(file),
}));

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  vi.stubGlobal('document', { title: '' });
});

const { initialConfig, useConfigStore } = await import('./SettingsContext');

const legacyFixture = new Uint8Array(
  readFileSync(join(__dirname, '..', 'Legacy', '__fixtures__', 'ofmg-rb-v3_1.pico2config'))
);

describe('importLegacySellerConfig', () => {
  const sendFeatureReport = vi.fn<HIDDevice['sendFeatureReport']>();
  const device: Partial<HIDDevice> = { sendFeatureReport };

  beforeEach(() => {
    sendFeatureReport.mockReset().mockResolvedValue(undefined);
    resizeSellerLogo.mockReset().mockResolvedValue(new Uint8Array([1, 2, 3]));
    resizeSellerFavicon.mockReset().mockResolvedValue(new Uint8Array([4, 5, 6]));
    useConfigStore.setState({
      ...initialConfig,
      config: proto.Config.create({}),
      connected: true,
      hidDevice: device as HIDDevice,
      seller: true,
      sellerCheck: true,
      simpleMode: false,
      type: 'pico2',
      gpioCount: 48,
      savedConfig: proto.Config.encode({}).finish(),
    });
  });

  afterEach(() => {
    const { writeTimeout, keepaliveTimeout } = useConfigStore.getState();
    if (writeTimeout) {
      clearTimeout(writeTimeout);
    }
    stopKeepaliveTimer(keepaliveTimeout);
    useConfigStore.setState({
      ...initialConfig,
      writeTimeout: undefined,
      keepaliveTimeout: undefined,
    });
  });

  it('imports the config, identity, and resized branding while keeping seller session state', async () => {
    const tool: BuilderToolConfig = {
      toolName: 'Acme Seller Tool',
      logo: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      icon: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      sections: [],
    };
    const dev: BuilderDeviceConfig = {
      vendorName: 'Acme Guitars',
      productName: 'Les Paul Kit',
      data: legacyFixture,
      pico2: true,
    };

    await useConfigStore.getState().importLegacySellerConfig(tool, dev);

    const state = useConfigStore.getState();
    expect(state.seller).toBe(true);
    expect(state.sellerCheck).toBe(true);
    expect(state.simpleMode).toBe(false);
    expect(state.type).toBe('pico2');
    expect(state.gpioCount).toBe(48);
    expect(state.configModified).toBe(true);
    expect(state.config.deviceName).toBe('Les Paul Kit');
    expect(state.config.manufacturerName).toBe('Acme Guitars');
    expect(state.toolInfo).toMatchObject({
      name: 'Acme Seller Tool',
      logo: new Uint8Array([1, 2, 3]),
      favicon: new Uint8Array([4, 5, 6]),
    });
    expect(state.config.profiles?.length).toBeGreaterThan(0);
    expect(resizeSellerLogo).toHaveBeenCalledTimes(1);
    expect(resizeSellerFavicon).toHaveBeenCalledTimes(1);
  });

  it('still imports the config with a warning if the logo or favicon fails to resize', async () => {
    resizeSellerLogo.mockRejectedValueOnce(new Error('bad logo'));
    resizeSellerFavicon.mockRejectedValueOnce(new Error('bad icon'));
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      arrayBuffer: async () => new Uint8Array([9]).buffer,
    } as Response);

    const tool: BuilderToolConfig = {
      toolName: 'Acme Seller Tool',
      logo: new Uint8Array([1, 2, 3]),
      icon: new Uint8Array([4, 5, 6]),
      sections: [],
    };
    const dev: BuilderDeviceConfig = {
      vendorName: 'Acme Guitars',
      productName: 'Les Paul Kit',
      data: legacyFixture,
      pico2: false,
    };

    try {
      await useConfigStore.getState().importLegacySellerConfig(tool, dev);
    } finally {
      fetchSpy.mockRestore();
    }

    const state = useConfigStore.getState();
    expect(state.toolInfo).toMatchObject({
      name: 'Acme Seller Tool',
      logo: new Uint8Array([9]),
    });
    expect(state.toolInfo?.favicon).toBeUndefined();
    expect(state.legacyImportWarnings.map((w) => w.key)).toEqual(
      expect.arrayContaining(['legacyImport.sellerLogoFailed', 'legacyImport.sellerFaviconFailed'])
    );
  });
});
