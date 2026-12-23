import { describe, expect, it } from 'vitest';
import { proto } from './config';
import { savedSellerConfig } from './savedConfigFields';
import {
  ConfigStreamError,
  ConfigStreamIo,
  crc32,
  crc32Combine,
  decodeSellerEntry,
  encodeMainConfig,
  readBrandingEntry,
  readConfigStream,
} from './sellerBranding';

function bytes(length: number, seed: number) {
  return Uint8Array.from({ length }, (_, i) => (i * 31 + seed * 7) & 0xff);
}

const logo = bytes(4000, 1);
const favicon = bytes(900, 2);

function brandedConfig(): proto.IConfig {
  return {
    devices: [],
    profiles: [],
    guiConfig: [
      { deviceid: 1, label: { label: 'Neck', pin: 2 } },
      { deviceid: 0, seller: { name: 'Acme Guitars', logo, favicon } },
    ],
    deviceName: 'Acme',
  };
}

// The device side of the config stream, as the firmware does it
function fakeDevice(main: Uint8Array, aux: Uint8Array, { seeks = true, chunkSize = 63 } = {}) {
  const data = new Uint8Array(main.length + aux.length);
  data.set(main);
  data.set(aux, main.length);
  let start = 0;
  const stats = { chunks: 0 };
  const io: ConfigStreamIo = {
    readInfo: async () => {
      start = 0;
      return proto.ConfigInfo.create({
        dataSize: data.length,
        dataCrc: crc32(data) | 0,
        mainSize: main.length,
        auxSize: aux.length,
        magic: 0xd2f1e365 | 0,
        configChunkSize: chunkSize,
      });
    },
    readChunk: async () => {
      stats.chunks++;
      const chunk = data.slice(start, start + chunkSize);
      start += chunk.length;
      return chunk;
    },
    seek: async (offset) => {
      if (seeks) {
        start = offset;
      }
    },
  };
  return { io, stats };
}

describe('crc32Combine', () => {
  it('gives the CRC of both parts together', () => {
    const a = bytes(1234, 3);
    const b = bytes(567, 4);
    const ab = new Uint8Array(a.length + b.length);
    ab.set(a);
    ab.set(b, a.length);
    expect(crc32Combine(crc32(a), crc32(b), b.length)).toBe(crc32(ab));
    expect(crc32Combine(crc32(a), crc32(new Uint8Array()), 0)).toBe(crc32(a));
  });
});

describe('encodeMainConfig', () => {
  it('puts the summary first and the branding last, and still decodes', () => {
    const main = encodeMainConfig(brandedConfig());
    const decoded = proto.Config.decode(main);
    expect(decoded.brandingSummary?.name).toBe('Acme Guitars');
    const entry = main.slice(main.length - decoded.brandingSummary!.size);
    expect(crc32(entry)).toBe(decoded.brandingSummary!.crc);
    expect(decodeSellerEntry(entry)?.logo).toEqual(logo);
    expect(decoded.guiConfig.find((x) => x.seller)?.seller?.favicon).toEqual(favicon);
    // What saves without a commit read the branding from
    expect(savedSellerConfig(main)?.name).toBe('Acme Guitars');
  });

  it('writes a decoded config back the same', () => {
    const main = encodeMainConfig(brandedConfig());
    expect(encodeMainConfig(proto.Config.decode(main))).toEqual(main);
  });

  it('leaves configs without branding plain', () => {
    const config = {
      ...brandedConfig(),
      guiConfig: [{ deviceid: 1, label: { label: 'Neck', pin: 2 } }],
    };
    expect(encodeMainConfig(config)).toEqual(proto.Config.encode(config).finish());
  });
});

describe('readConfigStream', () => {
  const aux = proto.AuxConfigBlock.encode({ states: [{ id: 3, state: 1 }] }).finish();

  it('reads everything but the branding', async () => {
    const main = encodeMainConfig(brandedConfig());
    const { io, stats } = fakeDevice(main, aux);
    const result = await readConfigStream(io, true, 'current');
    expect(result.branding).not.toBeNull();
    expect(result.aux).toEqual(Uint8Array.from(aux));
    const config = proto.Config.decode(result.main);
    expect(config.deviceName).toBe('Acme');
    expect(config.guiConfig.some((x) => x.seller)).toBe(false);
    expect(stats.chunks).toBeLessThan(5);

    const entry = await readBrandingEntry(io, result.branding!);
    expect(decodeSellerEntry(entry)?.name).toBe('Acme Guitars');
    const full = new Uint8Array(result.main.length + entry.length);
    full.set(result.main);
    full.set(entry, result.main.length);
    expect(full).toEqual(main);
  });

  it('fails the CRC on firmware that ignores the seek', async () => {
    const { io } = fakeDevice(encodeMainConfig(brandedConfig()), aux, { seeks: false });
    await expect(readConfigStream(io, true, 'current')).rejects.toThrow(ConfigStreamError);
  });

  it('reads it all when asked to', async () => {
    const main = encodeMainConfig(brandedConfig());
    const { io } = fakeDevice(main, aux, { seeks: false });
    const result = await readConfigStream(io, false, 'current');
    expect(result.branding).toBeNull();
    expect(result.main).toEqual(main);
  });

  it('reads old layout configs in full', async () => {
    const main = Uint8Array.from(proto.Config.encode(brandedConfig()).finish());
    const { io } = fakeDevice(main, aux);
    const result = await readConfigStream(io, true, 'current');
    expect(result.branding).toBeNull();
    expect(result.main).toEqual(main);
  });

  it('works with small bluetooth chunks and no aux', async () => {
    const main = encodeMainConfig(brandedConfig());
    const { io } = fakeDevice(main, new Uint8Array(), { chunkSize: 5 });
    const result = await readConfigStream(io, true, 'current');
    expect(result.branding?.offset).toBe(result.main.length);
    expect(result.aux.length).toBe(0);
  });
});
