import { readFileSync } from 'fs';
import { join } from 'path';
import protobuf from 'protobufjs/minimal';
import { describe, expect, it } from 'vitest';
import { parseBuilderConfig } from './builderConfig';
import { importLegacyConfig } from './importLegacyConfig';

const fixture = (name: string) =>
  new Uint8Array(readFileSync(join(__dirname, '__fixtures__', name)));

function encodeDevice(opts: {
  vendorName?: string;
  productName?: string;
  data?: Uint8Array;
  uf2?: Uint8Array[];
  pico2?: boolean;
}) {
  const w = protobuf.Writer.create();
  if (opts.vendorName) {
    w.uint32((1 << 3) | 2).string(opts.vendorName);
  }
  if (opts.productName) {
    w.uint32((2 << 3) | 2).string(opts.productName);
  }
  if (opts.data) {
    w.uint32((3 << 3) | 2).bytes(opts.data);
  }
  for (const block of opts.uf2 ?? []) {
    w.uint32((4 << 3) | 2).bytes(block);
  }
  if (opts.pico2) {
    w.uint32((5 << 3) | 0).bool(opts.pico2);
  }
  return w.finish();
}

function encodeSection(name: string, devices: Uint8Array[]) {
  const w = protobuf.Writer.create();
  w.uint32((1 << 3) | 2).string(name);
  for (const device of devices) {
    w.uint32((2 << 3) | 2).bytes(device);
  }
  return w.finish();
}

function encodeToolStore(opts: {
  toolName: string;
  logo?: Uint8Array;
  icon?: Uint8Array;
  sections?: Uint8Array[];
  oldConfigs?: Uint8Array[];
}) {
  const w = protobuf.Writer.create();
  w.uint32((1 << 3) | 2).string(opts.toolName);
  for (const old of opts.oldConfigs ?? []) {
    w.uint32((4 << 3) | 2).bytes(old);
  }
  // Color fields (5, 6, 7) that Builder writes and we skip
  w.uint32((5 << 3) | 2).bytes(new Uint8Array([0x08, 0xff]));
  w.uint32((6 << 3) | 2).bytes(new Uint8Array([0x08, 0x00]));
  w.uint32((7 << 3) | 2).bytes(new Uint8Array([0x08, 0xaa]));
  if (opts.logo) {
    w.uint32((8 << 3) | 2).bytes(opts.logo);
  }
  if (opts.icon) {
    w.uint32((9 << 3) | 2).bytes(opts.icon);
  }
  for (const section of opts.sections ?? []) {
    w.uint32((10 << 3) | 2).bytes(section);
  }
  return w.finish();
}

function encodeBuilderConfig(tools: Uint8Array[]) {
  const w = protobuf.Writer.create();
  for (const tool of tools) {
    w.uint32((1 << 3) | 2).bytes(tool);
  }
  return w.finish();
}

describe('parseBuilderConfig', () => {
  it('reads tools, sections, branding, and configs from Builder/config.bin', () => {
    const legacyBytes = fixture('ofmg-rb-v3_1.pico2config');
    const logo = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const icon = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 4, 5, 6]);
    const file = encodeBuilderConfig([
      encodeToolStore({
        toolName: 'Acme Guitars Tool',
        logo,
        icon,
        sections: [
          encodeSection('Guitars', [
            encodeDevice({
              vendorName: 'Acme Guitars',
              productName: 'Les Paul Kit',
              data: legacyBytes,
              uf2: [new Uint8Array(512).fill(0xab)],
              pico2: true,
            }),
          ]),
          encodeSection('Drums', [
            encodeDevice({
              vendorName: 'Acme Guitars',
              productName: 'Drum Kit',
              data: new Uint8Array(0),
              pico2: false,
            }),
          ]),
        ],
      }),
    ]);

    const tools = parseBuilderConfig(file);
    expect(tools).toHaveLength(1);
    expect(tools[0].toolName).toBe('Acme Guitars Tool');
    expect(tools[0].logo).toEqual(logo);
    expect(tools[0].icon).toEqual(icon);
    expect(tools[0].sections).toHaveLength(2);
    expect(tools[0].sections[0].name).toBe('Guitars');
    expect(tools[0].sections[0].configs[0]).toMatchObject({
      vendorName: 'Acme Guitars',
      productName: 'Les Paul Kit',
      pico2: true,
    });
    expect(tools[0].sections[0].configs[0].data).toEqual(legacyBytes);
    // Copied out of the outer buffer so UF2 blocks aren't retained
    expect(tools[0].sections[0].configs[0].data.buffer).not.toBe(file.buffer);
    expect(tools[0].sections[1].configs[0]).toMatchObject({
      vendorName: 'Acme Guitars',
      productName: 'Drum Kit',
      pico2: false,
    });

    // The extracted config decodes with importLegacyConfig
    const imported = importLegacyConfig(
      tools[0].sections[0].configs[0].data,
      tools[0].sections[0].configs[0].productName
    );
    expect(imported.config.profiles.length).toBeGreaterThan(0);
  });

  it('supports legacy flat OldConfigurations (field 4)', () => {
    const file = encodeBuilderConfig([
      encodeToolStore({
        toolName: 'Old Seller Tool',
        oldConfigs: [
          encodeDevice({
            vendorName: 'Old Vendor',
            productName: 'Old Guitar',
            data: fixture('ofmg-rb-v3_1.pico2config'),
          }),
        ],
      }),
    ]);
    const tools = parseBuilderConfig(file);
    expect(tools).toHaveLength(1);
    expect(tools[0].sections).toEqual([
      {
        name: '',
        configs: [
          expect.objectContaining({
            vendorName: 'Old Vendor',
            productName: 'Old Guitar',
            pico2: false,
          }),
        ],
      },
    ]);
  });

  it('also reads a length-prefixed branding.bin from a packaged tool', () => {
    const store = encodeToolStore({
      toolName: 'Packaged Tool',
      sections: [
        encodeSection('Kits', [
          encodeDevice({
            vendorName: 'Seller Co',
            productName: 'Kramer Kit',
            data: fixture('ofmg-rb-v3_1.pico2config'),
          }),
        ]),
      ],
    });
    const w = protobuf.Writer.create();
    w.uint32(store.length);
    const prefix = w.finish();
    const brandingBin = new Uint8Array(prefix.length + store.length);
    brandingBin.set(prefix, 0);
    brandingBin.set(store, prefix.length);

    const tools = parseBuilderConfig(brandingBin);
    expect(tools).toHaveLength(1);
    expect(tools[0].toolName).toBe('Packaged Tool');
    expect(tools[0].sections[0].configs[0].productName).toBe('Kramer Kit');
  });

  it("returns no tools for regular Santroller 1's ToolConfig config.bin", () => {
    const regularConfigBin = new Uint8Array(
      readFileSync(join(__dirname, '..', 'Migrate', '__fixtures__', 'santroller1-config.bin'))
    );
    expect(parseBuilderConfig(regularConfigBin)).toEqual([]);
  });

  it('returns no tools for an empty file and throws on corrupt data', () => {
    expect(parseBuilderConfig(new Uint8Array(0))).toEqual([]);
    // Wire type 7 is invalid in protobuf
    expect(() => parseBuilderConfig(new Uint8Array([0x0f, 0x01]))).toThrow();
  });
});
