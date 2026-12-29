import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proto } from './config';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const { DeviceStatus, initialConfig, readConfigFile, useConfigStore } =
  await import('./SettingsContext');
const { mergeProfiles } = await import('./mergeProfiles');

const profile = (uid: number, extra: Partial<proto.IProfile> = {}): proto.IProfile => ({
  assignments: [],
  mappings: [],
  leds: [],
  ...extra,
  opts: {
    uid,
    name: `Profile ${uid}`,
    faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
    deviceToEmulate: proto.SubType.Gamepad,
    deviceSlotIdVersion: 3,
    ...extra.opts,
  },
});
const i2c = (sda: number, block = 0) => ({ block, sda, scl: sda + 1, clock: 400000 });
const mux = (deviceid: number, inputPin: number, slow = false): proto.IDevice => ({
  deviceid,
  multiplexer: {
    inputPin,
    sixteenChannel: false,
    s0Pin: 10,
    s1Pin: 11,
    s2Pin: 12,
    s3Pin: -1,
    slow,
  },
});
const strip = (deviceid: number, pin: number, count = 5): proto.IDevice => ({
  deviceid,
  ws2812: { pin, type: proto.WS2812Type.Ws2812Grb, count },
});
const wii = (deviceid: number, sda: number): proto.IDevice => ({
  deviceid,
  wii: { i2c: i2c(sda), mappingMode: proto.MappingMode.PerInput },
});
const button = (input: proto.IInput): proto.IMapping => ({
  mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_A },
  input,
});
const muxInput = (deviceid: number): proto.IInput => ({ multiplexer: { deviceid, channel: 1 } });
const gpio = (pin: number): proto.IInput => ({
  gpio: { pin, pinMode: proto.PinMode.PullUp, analog: false },
});
const devices = (...list: proto.IDevice[]) =>
  Object.fromEntries(
    list.map((device) => {
      const type = Object.keys(device).find((x) => x !== 'deviceid')! as 'wii';
      const id = String(device.deviceid);
      return [id, new DeviceStatus(id, type, device)];
    })
  );
const merge = (
  existing: { profiles?: proto.IProfile[]; devices?: proto.IDevice[]; labels?: proto.IGuiConfig[] },
  imported: proto.IConfig,
  picked = (imported.profiles ?? []).map((_, i) => i)
) =>
  mergeProfiles(
    {
      profiles: existing.profiles ?? [profile(1)],
      devices: devices(...(existing.devices ?? [])),
      guiDevices: Object.fromEntries((existing.labels ?? []).map((x) => [x.deviceid, x])),
    },
    imported,
    picked
  );

describe('mergeProfiles', () => {
  it('adds only the picked profiles, with ids of their own', () => {
    const result = merge({}, { profiles: [profile(1), profile(2), profile(3)] }, [0, 2]);
    expect(result.profiles.map((x) => x.opts.name)).toEqual([
      'Profile 1',
      'Profile 1',
      'Profile 3',
    ]);
    expect(result.profiles.map((x) => x.opts.uid)).toEqual([1, 2, 3]);
    expect(result.firstAdded).toBe(1);
  });

  it('gives new devices free ids and points every reference at them', () => {
    const result = merge(
      { devices: [strip(0, 3), wii(1, 4)] },
      {
        devices: [mux(0, 26), strip(1, 6), { deviceid: 2, toggle: {} }],
        profiles: [
          profile(1, {
            mappings: [
              button(muxInput(0)),
              button({ toggle: { deviceid: 2, input: { shortcut: { inputs: [muxInput(0)] } } } }),
              button({ ...muxInput(0), digitalTriggerValue: 9 }),
            ],
            standbyWake: [{ input: muxInput(0) }],
            assignments: [{ assignments: [{ inputAnyTime: { input: muxInput(0) } }] }],
            leds: [
              {
                device: {
                  rgb: {
                    deviceId: 1,
                    startR: 0,
                    startG: 0,
                    startB: 0,
                    startW: 0,
                    endR: 0,
                    endG: 0,
                    endB: 0,
                    endW: 0,
                    hasStart: false,
                  },
                },
                mapping: { inputMapping: { input: muxInput(0) } },
              },
            ],
          }),
        ],
      }
    );
    const ids = Object.fromEntries(result.addedDevices.map((x) => [x.type, x.device.deviceid]));
    expect(Object.values(ids).sort()).toEqual([2, 3, 4]);
    const added = result.profiles[1];
    expect(added.mappings![0].input.multiplexer!.deviceid).toBe(ids.multiplexer);
    const toggle = added.mappings![1].input.toggle!;
    expect(toggle.deviceid).toBe(ids.toggle);
    expect(toggle.input!.shortcut!.inputs![0].multiplexer!.deviceid).toBe(ids.multiplexer);
    expect(added.mappings![2].input.digitalTriggerValue).toBe(9);
    expect(added.standbyWake![0].input.multiplexer!.deviceid).toBe(ids.multiplexer);
    expect(added.assignments![0].assignments![0].inputAnyTime!.input.multiplexer!.deviceid).toBe(
      ids.multiplexer
    );
    expect(added.leds![0].device.rgb!.deviceId).toBe(ids.ws2812);
    expect(added.leds![0].mapping.inputMapping!.input.multiplexer!.deviceid).toBe(ids.multiplexer);
  });

  it('shares devices that are the same hardware, and keeps the settings they have here', () => {
    const imported = {
      devices: [mux(0, 26), strip(1, 9)],
      profiles: [profile(1, { mappings: [button(muxInput(0))] })],
    };
    const same = merge({ devices: [mux(7, 26)] }, imported);
    expect(same.addedDevices).toEqual([]);
    expect(same.keptDevices).toEqual([]);
    expect(same.skippedDevices).toHaveLength(1);
    expect(same.profiles[1].mappings![0].input.multiplexer!.deviceid).toBe(7);
    const changed = merge({ devices: [mux(7, 26, true)] }, imported);
    expect(changed.addedDevices).toEqual([]);
    expect(changed.keptDevices).toHaveLength(1);
  });

  it('brings the device that fills a slot, unless there is one, and leaves slot ids alone', () => {
    const imported = {
      devices: [wii(0, 4)],
      profiles: [
        profile(1, {
          assignments: [{ assignments: [{ wiiExt: proto.WiiExtType.WiiClassicController }] }],
          mappings: [
            button({ wiiButton: { deviceid: 1, button: proto.WiiButtonType.WiiButtonClassicA } }),
          ],
        }),
      ],
    };
    const added = merge({ devices: [strip(0, 9)] }, imported);
    expect(added.addedDevices.map((x) => x.type)).toEqual(['wii']);
    expect(added.profiles[1].mappings![0].input.wiiButton!.deviceid).toBe(1);
    expect(merge({ devices: [wii(0, 8)] }, imported).addedDevices).toEqual([]);
  });

  it('brings a secondary pico along with the device on it', () => {
    const result = merge(
      { devices: [strip(0, 9)] },
      {
        devices: [{ deviceid: 0, peripheral: { i2c: i2c(4), address: 1, devices: [mux(5, 26)] } }],
        profiles: [profile(1, { mappings: [button(muxInput(5))] })],
      }
    );
    expect(result.addedDevices.map((x) => [x.type, x.device.deviceid, x.parentId])).toEqual([
      ['peripheral', 1, undefined],
      ['multiplexer', 2, '1'],
    ]);
    expect(result.profiles[1].mappings![0].input.multiplexer!.deviceid).toBe(2);
  });

  it('points out pins that would be used twice, but not a shared bus', () => {
    const accelerometer = { deviceid: 0, accelerometer: { i2c: i2c(4) } };
    const imported = {
      devices: [accelerometer, mux(1, 26)],
      profiles: [
        profile(1, {
          mappings: [
            button({
              accelerometer: { deviceid: 0, type: proto.AccelerometerInputType.AccelerometerX },
            }),
            button(muxInput(1)),
            button(gpio(9)),
          ],
        }),
      ],
    };
    const result = merge(
      {
        devices: [wii(0, 4), strip(1, 9)],
        profiles: [profile(1, { mappings: [button(gpio(10))] })],
      },
      imported
    );
    expect(result.pinClashes.map((x) => x.pin)).toEqual([9, 10]);
    expect(merge({ devices: [wii(0, 14)] }, imported).pinClashes.map((x) => x.pin)).toEqual([4, 5]);
  });

  it('keeps pinned profiles last, with one of each', () => {
    const standby = profile(5, { opts: { standbyLighting: true } as proto.IProfileOpts });
    const global = profile(6, { opts: { globalProfile: true } as proto.IProfileOpts });
    const result = merge(
      { profiles: [profile(1), global] },
      { profiles: [profile(1), standby, global] }
    );
    expect(
      result.profiles.map((x) =>
        x.opts.standbyLighting ? 'standby' : x.opts.globalProfile ? 'global' : 'normal'
      )
    ).toEqual(['normal', 'normal', 'standby', 'global']);
    expect(new Set(result.profiles.map((x) => x.opts.uid)).size).toBe(4);
  });

  it('only adds labels to the new profiles', () => {
    const pin = (deviceid: number, label: string, on: number, profiles: number[] = []) => ({
      deviceid,
      label: { label, pin: on },
      profiles,
    });
    const result = merge(
      { labels: [pin(0, 'Mine', 2), pin(1, 'Same', 3, [1])] },
      {
        profiles: [profile(1), profile(2)],
        guiConfig: [
          pin(0, 'Theirs', 2),
          pin(1, 'Same', 3),
          pin(2, 'New', 4),
          pin(3, 'Unpicked', 5, [2]),
        ],
      },
      [0]
    );
    expect(Object.values(result.guiDevices).map((x) => [x.label!.label, x.profiles])).toEqual([
      ['Mine', []],
      ['Same', [1, 2]],
      ['New', [2]],
    ]);
  });
});

describe('adding profiles from a file', () => {
  // jsdom's File can't be read
  const file = (contents: string) => ({ text: () => Promise.resolve(contents) }) as File;
  beforeEach(() => {
    useConfigStore.setState({
      ...initialConfig,
      config: proto.Config.create({ profiles: [profile(1)] }),
      deviceStatus: devices(strip(0, 9)),
      currentProfile: 0,
      // nothing to save to
      saveConfig: () => Promise.resolve(false),
    });
  });
  afterEach(() => {
    useConfigStore.setState({ ...initialConfig });
  });

  it('adds them to the store, and they survive being built into a config', async () => {
    const exported = JSON.stringify({
      config: proto.Config.fromObject({
        devices: [
          mux(0, 26),
          { deviceid: 1, cycle: { type: proto.CycleType.slots, values: [0, 1] } },
        ],
        profiles: [
          profile(1, {
            mappings: [button(muxInput(0)), button({ cycle: { deviceid: 1, input: gpio(2) } })],
          }),
        ],
      }).toJSON(),
      aux: { states: [{ id: 1, state: 1 }] },
    });
    useConfigStore.getState().addProfilesFromConfig(await readConfigFile(file(exported)), [0]);
    const state = useConfigStore.getState();
    expect(state.currentProfile).toBe(1);
    expect(Object.keys(state.mappingStatus[1])).toHaveLength(2);
    const { config, aux } = state.buildConfig();
    expect(proto.Config.verify(config)).toBeNull();
    expect(config.profiles).toHaveLength(2);
    expect(config.devices!.map((x) => x.deviceid)).toEqual([0, 1, 2]);
    expect(config.profiles![1].mappings![0].input.multiplexer!.deviceid).toBe(1);
    expect(aux.states).toMatchObject([{ id: 2, state: 1 }]);
  });

  it('refuses files that are not an exported config', async () => {
    await expect(readConfigFile(file('{"error": "x"}'))).rejects.toThrow();
    await expect(readConfigFile(file('nope'))).rejects.toThrow();
  });
});
