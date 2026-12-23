import { Reader, Writer } from 'protobufjs/minimal';
import { CRC32 } from '@/CRC32.js';
import { proto } from './config.js';

// The seller logo and favicon can take up most of a config, and the config is read 63 bytes at a
// time, so they're kept out of the way of connecting. The tool writes a commercial config as
//   [Config.brandingSummary] [the rest of the config] [the seller's guiConfig entry]
// and reads everything but that last entry first (seeking over it with SeekConfigCommand), checking
// it against the summary's CRC. The entry itself is fetched once the tool is up.

// Config.brandingSummary = 14 and Config.guiConfig = 4, both length delimited
const SUMMARY_TAG = (14 << 3) | 2;
const GUI_CONFIG_TAG = (4 << 3) | 2;

export function crc32(bytes: Uint8Array): number {
  return new CRC32().calculate(bytes) >>> 0;
}

function gf2MatrixTimes(mat: number[], vector: number): number {
  let sum = 0;
  for (let i = 0, vec = vector; vec !== 0; i++, vec >>>= 1) {
    if (vec & 1) {
      sum ^= mat[i];
    }
  }
  return sum >>> 0;
}

function gf2MatrixSquare(square: number[], mat: number[]) {
  for (let n = 0; n < 32; n++) {
    square[n] = gf2MatrixTimes(mat, mat[n]);
  }
}

// The CRC32 of A followed by B, from the CRC32s of each and B's length (zlib's crc32_combine)
export function crc32Combine(crc1: number, crc2: number, length2: number): number {
  let len2 = length2;
  if (len2 <= 0) {
    return crc1 >>> 0;
  }
  const even: number[] = new Array(32);
  const odd: number[] = new Array(32);
  odd[0] = 0xedb88320;
  for (let n = 1, row = 1; n < 32; n++, row <<= 1) {
    odd[n] = row >>> 0;
  }
  gf2MatrixSquare(even, odd);
  gf2MatrixSquare(odd, even);
  let crc = crc1 >>> 0;
  do {
    gf2MatrixSquare(even, odd);
    if (len2 & 1) {
      crc = gf2MatrixTimes(even, crc);
    }
    len2 = Math.floor(len2 / 2);
    if (len2 === 0) {
      break;
    }
    gf2MatrixSquare(odd, even);
    if (len2 & 1) {
      crc = gf2MatrixTimes(odd, crc);
    }
    len2 = Math.floor(len2 / 2);
  } while (len2 !== 0);
  return (crc ^ crc2) >>> 0;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

// The main config as it goes on the device: with seller branding, the summary first and the
// branding last. Without, a plain Config
export function encodeMainConfig(config: proto.IConfig): Uint8Array {
  const guiConfig = config.guiConfig ?? [];
  const sellerEntry = guiConfig.find((x) => x.seller);
  const rest = proto.Config.encode({
    ...config,
    guiConfig: sellerEntry ? guiConfig.filter((x) => !x.seller) : guiConfig,
    brandingSummary: null,
  }).finish();
  if (!sellerEntry?.seller) {
    return rest;
  }
  const entry = Writer.create()
    .uint32(GUI_CONFIG_TAG)
    .bytes(proto.GuiConfig.encode(sellerEntry).finish())
    .finish();
  const summary = Writer.create()
    .uint32(SUMMARY_TAG)
    .bytes(
      proto.BrandingSummary.encode({
        name: sellerEntry.seller.name ?? '',
        size: entry.length,
        crc: crc32(entry),
      }).finish()
    )
    .finish();
  return concat(summary, rest, entry);
}

// The seller config from its guiConfig entry, as encodeMainConfig wrote it
export function decodeSellerEntry(entry: Uint8Array): proto.ISellerConfig | undefined {
  const reader = Reader.create(entry);
  if (reader.uint32() !== GUI_CONFIG_TAG) {
    return undefined;
  }
  return proto.GuiConfig.decode(reader.bytes()).seller ?? undefined;
}

// Where the summary at the start of a main config ends, or 'more' if it needs more bytes than
// there are, or null if the config doesn't start with one
function summaryEnd(bytes: Uint8Array): number | 'more' | null {
  if (bytes.length === 0) {
    return 'more';
  }
  if (bytes[0] !== SUMMARY_TAG) {
    return null;
  }
  let length = 0;
  for (let i = 1, shift = 0; i < 6; i++, shift += 7) {
    if (i >= bytes.length) {
      return 'more';
    }
    length += (bytes[i] & 0x7f) * 2 ** shift;
    if (!(bytes[i] & 0x80)) {
      return i + 1 + length;
    }
  }
  return null;
}

export interface PendingBranding {
  // Where the seller's guiConfig entry starts in the data, and how much of it there is
  offset: number;
  size: number;
  crc: number;
}

export interface ConfigStreamIo {
  // Reads ConfigInfo, which starts the stream again from the beginning
  readInfo: () => Promise<proto.ConfigInfo>;
  // The next ReportIdConfig read, without its report id
  readChunk: () => Promise<Uint8Array>;
  seek: (offset: number) => Promise<void>;
}

export class ConfigStreamError extends Error {}

export interface ConfigStreamResult {
  info: proto.ConfigInfo;
  // The main config, without the branding when it was left out
  main: Uint8Array;
  // Everything after the main config (the aux block)
  aux: Uint8Array;
  branding: PendingBranding | null;
}

async function readInto(
  io: ConfigStreamIo,
  data: Uint8Array,
  from: number,
  to: number,
  chunkSize: number,
  which: string
): Promise<number> {
  let pos = from;
  while (pos < to) {
    const slice = await io.readChunk();
    const toCopy = Math.min(slice.byteLength, chunkSize, data.length - pos);
    if (toCopy <= 0) {
      throw new ConfigStreamError(`${which} config stopped after ${pos} of ${data.length} bytes`);
    }
    data.set(slice.subarray(0, toCopy), pos);
    pos += toCopy;
  }
  return pos;
}

// Reads the config, leaving out the seller branding when skipBranding is set and the config has
// a summary of it. Only firmware that takes SeekConfigCommand can do that: other firmware carries
// on from where it was, which shows up as a CRC mismatch
export async function readConfigStream(
  io: ConfigStreamIo,
  skipBranding: boolean,
  which: string
): Promise<ConfigStreamResult> {
  const info = await io.readInfo();
  const mainSize = info.mainSize;
  const data = new Uint8Array(info.dataSize);
  // Anything past the chunk size is padding, which some bluetooth hosts pass on. Older firmware
  // doesn't say how big its chunks are
  const chunkSize = info.configChunkSize || Infinity;
  let pos = 0;
  let branding: PendingBranding | null = null;
  if (skipBranding && mainSize > 0) {
    let end = summaryEnd(data.subarray(0, pos));
    while (end === 'more' && pos < mainSize) {
      pos = await readInto(io, data, pos, pos + 1, chunkSize, which);
      end = summaryEnd(data.subarray(0, pos));
    }
    if (typeof end === 'number' && end <= mainSize) {
      if (pos < end) {
        pos = await readInto(io, data, pos, end, chunkSize, which);
      }
      let summary: proto.BrandingSummary | undefined;
      try {
        summary = proto.Config.decode(data.subarray(0, end)).brandingSummary ?? undefined;
      } catch {
        throw new ConfigStreamError(`${which} config branding summary was unreadable`);
      }
      const offset = summary ? mainSize - summary.size : -1;
      if (summary && summary.size > 0 && offset >= end) {
        if (pos < offset) {
          pos = await readInto(io, data, pos, offset, chunkSize, which);
        }
        // A small config can be read past the start of the branding already, the rest is skipped
        if (pos < mainSize) {
          if (mainSize < data.length) {
            await io.seek(mainSize);
          }
          pos = mainSize;
          branding = { offset, size: summary.size, crc: summary.crc >>> 0 };
        }
      }
    }
  }
  await readInto(io, data, pos, data.length, chunkSize, which);

  // The config is read as a stream of chunks, so a chunk lost or read twice on the way (which
  // happens now and then over bluetooth) shifts everything after it
  let crc: number;
  if (branding) {
    const prefix = crc32(data.subarray(0, branding.offset));
    const tail = data.subarray(mainSize);
    crc = crc32Combine(crc32Combine(prefix, branding.crc, branding.size), crc32(tail), tail.length);
  } else {
    crc = crc32(data);
  }
  if (crc !== info.dataCrc >>> 0) {
    throw new ConfigStreamError(
      `${which} config CRC didn't match (got ${crc}, expected ${info.dataCrc >>> 0})`
    );
  }
  return {
    info,
    main: data.slice(0, branding ? branding.offset : mainSize),
    aux: data.slice(mainSize),
    branding,
  };
}

// The seller's guiConfig entry that readConfigStream left out
export async function readBrandingEntry(
  io: ConfigStreamIo,
  branding: PendingBranding
): Promise<Uint8Array> {
  const info = await io.readInfo();
  // The aux block changes under us all the time, but the main config only changes when it's saved
  if (info.mainSize - branding.size !== branding.offset) {
    throw new ConfigStreamError('config changed before its branding was read');
  }
  await io.seek(branding.offset);
  const chunkSize = info.configChunkSize || Infinity;
  const entry = new Uint8Array(branding.size);
  await readInto(io, entry, 0, entry.length, chunkSize, 'branding');
  if (crc32(entry) !== branding.crc) {
    throw new ConfigStreamError("branding CRC didn't match");
  }
  return entry;
}

// The last branding read, so reconnecting to the same device doesn't read it again
const CACHE_KEY = 'sellerBranding';

export function cachedBrandingEntry(branding: PendingBranding): Uint8Array | null {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    if (!cached || cached.crc !== branding.crc) {
      return null;
    }
    const entry = Uint8Array.from(atob(cached.entry), (c) => c.charCodeAt(0));
    return entry.length === branding.size && crc32(entry) === branding.crc ? entry : null;
  } catch {
    return null;
  }
}

export function cacheBrandingEntry(entry: Uint8Array) {
  try {
    let binary = '';
    for (const byte of entry) {
      binary += String.fromCharCode(byte);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify({ crc: crc32(entry), entry: btoa(binary) }));
  } catch {
    // Only a cache
  }
}
