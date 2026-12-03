import protobuf from 'protobufjs/minimal';

export interface BuilderDeviceConfig {
  vendorName: string;
  productName: string;
  // A SerializedConfiguration, the same format as an exported .picoconfig
  data: Uint8Array;
  pico2: boolean;
}

export interface BuilderSection {
  name: string;
  configs: BuilderDeviceConfig[];
}

export interface BuilderToolConfig {
  toolName: string;
  logo: Uint8Array;
  icon: Uint8Array;
  sections: BuilderSection[];
}

// Where Santroller 1's Builder keeps its saved seller tools, for the website, which has to be
// handed it
export const BUILDER_CONFIG_PATHS = {
  windows: '%APPDATA%\\SantrollerConfigurator\\Builder\\config.bin',
  macos: '/Users/Shared/Library/Application Support/SantrollerConfigurator/Builder/config.bin',
  linux: '~/.config/SantrollerConfigurator/Builder/config.bin',
};

// Reads Builder/config.bin automatically on the desktop app, or returns null when it isn't there
// (or on the website)
export async function readDesktopBuilderConfig(): Promise<Uint8Array | null> {
  if (typeof window === 'undefined' || !('isTauri' in window)) {
    return null;
  }
  const { invoke } = await import('@tauri-apps/api/core');
  const data = await invoke<ArrayBuffer | null>('s1_builder_config');
  return data ? new Uint8Array(data) : null;
}

function parseDeviceConfig(bytes: Uint8Array): BuilderDeviceConfig {
  const reader = protobuf.Reader.create(bytes);
  let vendorName = '';
  let productName = '';
  let data = new Uint8Array(0);
  let pico2 = false;
  while (reader.pos < reader.len) {
    const tag = reader.uint32();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 2) {
      vendorName = reader.string();
    } else if (field === 2 && wire === 2) {
      productName = reader.string();
    } else if (field === 3 && wire === 2) {
      // Copy out of the file buffer so the skipped UF2 blocks don't stay pinned in memory
      data = new Uint8Array(reader.bytes());
    } else if (field === 5 && wire === 0) {
      pico2 = reader.bool();
    } else {
      reader.skipType(wire);
    }
  }
  return { vendorName, productName, data, pico2 };
}

function parseSection(bytes: Uint8Array): BuilderSection {
  const reader = protobuf.Reader.create(bytes);
  let name = '';
  const configs: BuilderDeviceConfig[] = [];
  while (reader.pos < reader.len) {
    const tag = reader.uint32();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 2) {
      name = reader.string();
    } else if (field === 2 && wire === 2) {
      configs.push(parseDeviceConfig(reader.bytes()));
    } else {
      reader.skipType(wire);
    }
  }
  return { name, configs };
}

function parseToolStore(bytes: Uint8Array): BuilderToolConfig {
  const reader = protobuf.Reader.create(bytes);
  let toolName = '';
  let logo = new Uint8Array(0);
  let icon = new Uint8Array(0);
  const oldConfigs: BuilderDeviceConfig[] = [];
  const sections: BuilderSection[] = [];
  while (reader.pos < reader.len) {
    const tag = reader.uint32();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 2) {
      toolName = reader.string();
    } else if (field === 4 && wire === 2) {
      oldConfigs.push(parseDeviceConfig(reader.bytes()));
    } else if (field === 8 && wire === 2) {
      logo = new Uint8Array(reader.bytes());
    } else if (field === 9 && wire === 2) {
      icon = new Uint8Array(reader.bytes());
    } else if (field === 10 && wire === 2) {
      sections.push(parseSection(reader.bytes()));
    } else {
      reader.skipType(wire);
    }
  }
  if (oldConfigs.length > 0) {
    sections.push({ name: '', configs: oldConfigs });
  }
  return { toolName, logo, icon, sections };
}

function tryParseBrandingBin(file: Uint8Array): BuilderToolConfig[] | null {
  try {
    const reader = protobuf.Reader.create(file);
    const len = reader.uint32();
    if (len === 0 || reader.pos + len !== file.length) {
      return null;
    }
    const tool = parseToolStore(file.subarray(reader.pos, reader.pos + len));
    if (!tool.toolName && tool.sections.length === 0) {
      return null;
    }
    return [tool];
  } catch {
    return null;
  }
}

// Santroller 1's Builder/config.bin is a protobuf-net SerialisedBuilderConfig whose field 1 is a
// repeated SerialisedBrandedConfigurationStore. Packaged branded tools also write a single
// length-prefixed SerialisedBrandedConfigurationStore as branding.bin.
export function parseBuilderConfig(file: Uint8Array): BuilderToolConfig[] {
  if (file.length === 0) {
    return [];
  }
  let primaryError: unknown;
  try {
    const tools: BuilderToolConfig[] = [];
    const reader = protobuf.Reader.create(file);
    while (reader.pos < reader.len) {
      const tag = reader.uint32();
      if (tag === ((1 << 3) | 2)) {
        tools.push(parseToolStore(reader.bytes()));
      } else {
        reader.skipType(tag & 7);
      }
    }
    if (tools.length > 0) {
      return tools;
    }
  } catch (e) {
    primaryError = e;
  }
  const branded = tryParseBrandingBin(file);
  if (branded) {
    return branded;
  }
  if (primaryError) {
    throw primaryError;
  }
  return [];
}
