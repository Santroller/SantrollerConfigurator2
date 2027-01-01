import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proto } from '@/components/SettingsContext/config';

import '@/i18n/config';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
});

const { initialConfig, useConfigStore } =
  await import('@/components/SettingsContext/SettingsContext');
const { GUITAR_TARGETS, getTargetPin, setTargetPin } = await import('./guitar/guitarMappingUtils');
const { addPlatter, BASE_PINOUT, baseTarget, isPlatterConfigured } =
  await import('./turntable/turntableSetup');
const {
  configureDrumKit,
  countMappedPads,
  drumChip,
  drumLayout,
  isDrumKitConfigured,
  muxChip,
  findMux,
} = await import('./drums/drumSetup');
const { labelPin, pinName, setPinName, wiredGpio } = await import('./wiredInputs');

const applyBasePinout = () =>
  BASE_PINOUT.forEach((base) => setTargetPin(baseTarget(base), base.pin, base.analog));

const profile = (deviceToEmulate: proto.SubType): proto.IProfile => ({
  opts: {
    uid: 1,
    name: 'Profile',
    faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
    deviceToEmulate,
  },
  assignments: [],
  mappings: [],
  leds: [],
});

function setUp(deviceToEmulate: proto.SubType) {
  const profiles = [profile(deviceToEmulate)];
  useConfigStore.setState({
    ...initialConfig,
    config: proto.Config.create({ profiles }),
    deviceStatus: {},
    guiDevices: {},
    mappingStatus: profiles.map(() => ({})),
    currentProfile: 0,
    saveConfig: () => Promise.resolve(false),
  });
}

const devices = () => Object.values(useConfigStore.getState().deviceStatus);
const singleInputs = () => devices().filter((d) => d.device.singleInput);
const mappings = () => useConfigStore.getState().config.profiles![0].mappings ?? [];

describe('guides wire pins through single input devices', () => {
  afterEach(() => {
    useConfigStore.setState({ ...initialConfig });
  });

  describe('guitar', () => {
    beforeEach(() => setUp(proto.SubType.GuitarHeroGuitar));

    it('puts a target on a single input device for its pin, synced', () => {
      setTargetPin(GUITAR_TARGETS.WHAMMY, 27, true);
      expect(singleInputs()).toHaveLength(1);
      const [device] = singleInputs();
      expect(device.device.syncCalibration).toBe(true);
      expect(device.device.singleInput!.input!.gpio).toMatchObject({ pin: 27, analog: true });
      expect(mappings()[0].input).toEqual({ singleInput: { deviceid: device.device.deviceid } });
      expect(getTargetPin(useConfigStore.getState(), GUITAR_TARGETS.WHAMMY)).toBe(27);
    });

    it('moves the device when the target is rewired, instead of adding another', () => {
      setTargetPin(GUITAR_TARGETS.WHAMMY, 27, true);
      setTargetPin(GUITAR_TARGETS.WHAMMY, 28, true);
      expect(singleInputs()).toHaveLength(1);
      expect(getTargetPin(useConfigStore.getState(), GUITAR_TARGETS.WHAMMY)).toBe(28);
    });

    it('shares a device between targets on the same pin, and drops ones left unused', () => {
      setTargetPin(GUITAR_TARGETS.FRET_GREEN, 2);
      setTargetPin(GUITAR_TARGETS.FRET_RED, 3);
      expect(singleInputs()).toHaveLength(2);
      // red moves onto green's pin, so its own device is left unused
      setTargetPin(GUITAR_TARGETS.FRET_RED, 2);
      expect(singleInputs()).toHaveLength(1);
      const [green, red] = mappings();
      expect(red.input).toEqual(green.input);
    });

    it('leaves an unpicked pin off devices', () => {
      setTargetPin(GUITAR_TARGETS.FRET_GREEN, -1);
      expect(singleInputs()).toHaveLength(0);
      expect(mappings()[0].input?.gpio?.pin).toBe(-1);
    });
  });

  describe('turntable', () => {
    beforeEach(() => setUp(proto.SubType.DjHeroTurntable));

    it('puts every base pin on a device, and reuses them when run again', () => {
      applyBasePinout();
      const count = singleInputs().length;
      expect(count).toBeGreaterThan(0);
      expect(mappings().every((m) => m.input?.singleInput)).toBe(true);
      const pins = BASE_PINOUT.map((base) =>
        getTargetPin(useConfigStore.getState(), baseTarget(base))
      );
      expect(pins).toEqual(BASE_PINOUT.map(({ pin }) => pin));
      applyBasePinout();
      expect(singleInputs()).toHaveLength(count);
      expect(mappings()).toHaveLength(count);
    });

    it('can still see the pins through the devices', () => {
      applyBasePinout();
      const state = useConfigStore.getState();
      expect(mappings().every((m) => (wiredGpio(state, m.input)?.pin ?? -1) >= 0)).toBe(true);
    });
  });

  describe('turntable platters', () => {
    const state = () => useConfigStore.getState();
    const platters = () => devices().filter((d) => d.device.djhTurntable);

    beforeEach(() => setUp(proto.SubType.Gamepad));

    it('makes the profile a turntable and puts both on the same pins, once', () => {
      addPlatter(true);
      expect(isPlatterConfigured(state(), true)).toBe(true);
      expect(isPlatterConfigured(state(), false)).toBe(false);
      addPlatter(false);
      addPlatter(true);
      expect(platters().map((d) => d.device.djhTurntable!.i2c!.sda)).toEqual([18, 18]);
      expect(state().config.profiles![0].opts.deviceToEmulate).toBe(proto.SubType.DjHeroTurntable);
    });

    it('gives one added without pins the guide pins', () => {
      state().addDevice('djhTurntable', undefined, (device) => {
        device.djhTurntable!.left = true;
        device.djhTurntable!.i2c = { ...device.djhTurntable!.i2c, sda: -1, scl: -1 };
      });
      expect(isPlatterConfigured(state(), true)).toBe(false);
      addPlatter(true);
      expect(isPlatterConfigured(state(), true)).toBe(true);
      expect(platters()).toHaveLength(1);
    });
  });

  describe('drums', () => {
    beforeEach(() => setUp(proto.SubType.GuitarHeroDrums));

    it('puts the pads on a drum kit and maps the profile from it', () => {
      configureDrumKit('gh', '74hc4051');
      const kits = devices().filter((d) => d.device.drumKit);
      expect(kits).toHaveLength(1);
      expect(kits[0].device.drumKit!.pads).toHaveLength(6);
      expect(kits[0].device.syncCalibration).toBe(true);
      expect(mappings()).toHaveLength(6);
      expect(mappings().every((m) => m.input?.drumKit)).toBe(true);
      // a hit has to pass min, as triggers ignore their deadzone
      expect(mappings().find((m) => m.mapping?.ghDrumAxis != null)?.min).toBe(4000);
      expect(countMappedPads(useConfigStore.getState(), 'gh')).toBe(6);
    });

    it('reuses the kit when run again', () => {
      configureDrumKit('gh', '74hc4051');
      configureDrumKit('gh', '74hc4067');
      expect(devices().filter((d) => d.device.drumKit)).toHaveLength(1);
      expect(mappings()).toHaveLength(6);
    });

    it('still finds the multiplexer once its pins are changed', () => {
      configureDrumKit('gh', '74hc4051');
      const store = useConfigStore.getState();
      const mux = findMux(store)!;
      store.updateDevice(
        { ...mux.device, multiplexer: { ...mux.device.multiplexer!, inputPin: 27 } },
        mux.id
      );
      expect(isDrumKitConfigured(useConfigStore.getState())).toBe(true);
      configureDrumKit('gh', 'cd4067');
      expect(devices().filter((d) => d.device.multiplexer)).toHaveLength(1);
      const moved = findMux(useConfigStore.getState())!.device.multiplexer!;
      expect([moved.inputPin, moved.s3Pin, muxChip(moved)]).toEqual([27, 5, 'cd4067']);
    });

    const state = () => useConfigStore.getState();
    const ads = () => devices().filter((d) => d.device.ads1115);
    const padInputs = () =>
      devices()
        .flatMap((d) => d.device.drumKit?.pads ?? [])
        .map((p) => p.input!);

    it.each(['ads1115', '74hc4051'] as const)('wires a Rock Band kick to its own pin (%s)', (c) => {
      configureDrumKit('rb', c);
      const kick = mappings().find((m) => m.mapping?.rbDrumButton != null);
      expect(wiredGpio(state(), kick?.input)).toMatchObject({ pin: 12, analog: false });
      expect(padInputs().filter((i) => i.gpio)).toHaveLength(1);
      expect(isDrumKitConfigured(state())).toBe(true);
    });

    it.each([
      ['gh', 6, [26, 27]],
      ['rbCymbals', 8, [26, 27, 28, 12]],
    ] as const)('puts what an ADS1115 has no room for on the Pico (%s)', (layout, count, pins) => {
      configureDrumKit(layout, 'ads1115');
      expect(ads()).toHaveLength(1);
      expect(padInputs().flatMap((i) => i.ads1115?.channel ?? [])).toEqual([0, 1, 2, 3]);
      expect(padInputs().flatMap((i) => i.gpio?.pin ?? [])).toEqual(pins);
      expect(mappings()).toHaveLength(count);
      expect([drumLayout(state()), isDrumKitConfigured(state())]).toEqual([layout, true]);
    });

    it('fits cymbals on an 8 channel multiplexer, each on its own lane', () => {
      configureDrumKit('rbCymbals', '74hc4051');
      expect(padInputs().flatMap((i) => i.multiplexer?.channel ?? [])).toEqual([
        0, 1, 2, 3, 4, 5, 6,
      ]);
      expect(new Set(mappings().map((m) => JSON.stringify(m.mapping))).size).toBe(8);
      expect([drumLayout(state()), isDrumKitConfigured(state())]).toEqual(['rbCymbals', true]);
    });

    it.each(['ads1115', '74hc4051'] as const)('swaps layouts without stray pads (%s)', (chip) => {
      for (const layout of ['rbCymbals', 'rb', 'rbCymbals', 'gh', 'rbCymbals'] as const) {
        configureDrumKit(layout, chip);
        expect(padInputs()).toHaveLength({ gh: 6, rb: 5, rbCymbals: 8 }[layout]);
        const own = mappings().filter((m) =>
          layout === 'gh' ? m.mapping?.ghDrumAxis != null : m.mapping?.ghDrumAxis == null
        );
        expect(own).toHaveLength(padInputs().length);
        expect([drumLayout(state()), isDrumKitConfigured(state())]).toEqual([layout, true]);
      }
    });

    it('keeps pins the pads were moved to', () => {
      configureDrumKit('gh', 'ads1115');
      const kit = devices().find((d) => d.device.drumKit)!;
      const pads = kit.device.drumKit!.pads!.map((p) =>
        p.input?.gpio?.pin === 27 ? { ...p, input: { gpio: { ...p.input.gpio, pin: 28 } } } : p
      );
      state().updateDevice({ ...kit.device, drumKit: { pads } }, kit.id);
      configureDrumKit('gh', 'ads1115');
      expect(padInputs().flatMap((i) => i.gpio?.pin ?? [])).toEqual([26, 28]);
    });

    it('moves the kit between chips and families, leaving nothing behind', () => {
      configureDrumKit('gh', '74hc4051');
      configureDrumKit('gh', 'ads1115');
      expect(findMux(state())).toBeUndefined();
      expect([drumChip(state()), isDrumKitConfigured(state())]).toEqual(['ads1115', true]);
      configureDrumKit('rb', 'ads1115');
      expect(ads()).toHaveLength(1);
      expect(padInputs()).toHaveLength(5);
      expect(isDrumKitConfigured(state())).toBe(true);
      configureDrumKit('gh', 'cd4051');
      expect(ads()).toHaveLength(0);
      expect([drumChip(state()), isDrumKitConfigured(state())]).toEqual(['cd4051', true]);
    });

    it('keeps a chip something else still reads from, and pads that were added to it', () => {
      configureDrumKit('rb', '74hc4051');
      const kit = devices().find((d) => d.device.drumKit)!;
      const mux = findMux(state())!;
      const cymbal = {
        id: 20,
        type: proto.DrumPadType.DrumPadGreenCymbal,
        input: { multiplexer: { deviceid: Number(mux.id), channel: 7 } },
      };
      state().updateDevice(
        { ...kit.device, drumKit: { pads: [...kit.device.drumKit!.pads!, cymbal] } },
        kit.id
      );
      configureDrumKit('rb', 'ads1115');
      expect(state().deviceStatus[mux.id]).toBeDefined();
      expect(padInputs()).toContainEqual(cymbal.input);
      expect(isDrumKitConfigured(state())).toBe(true);
    });
  });

  describe('pin labels', () => {
    const pinLabels = () =>
      Object.values(useConfigStore.getState().guiDevices).flatMap((l) =>
        l.label ? [l.label] : []
      );
    const labelOn = (pin: number) => pinLabels().find((l) => l.pin === pin)?.label;

    beforeEach(() => setUp(proto.SubType.GuitarHeroGuitar));

    it('names the pins guides wire after what they play', () => {
      setTargetPin(GUITAR_TARGETS.WHAMMY, 27, true);
      expect(labelOn(27)).toBe('Whammy');
      setTargetPin(GUITAR_TARGETS.STRUM_UP, 7);
      expect(labelOn(7)).toMatch(/^Strum Up/);
    });

    it('leaves a pin the user already named alone', () => {
      useConfigStore.getState().addPinLabel(27, 'My whammy');
      setTargetPin(GUITAR_TARGETS.WHAMMY, 27, true);
      expect(
        pinLabels()
          .filter((l) => l.pin === 27)
          .map((l) => l.label)
      ).toEqual(['My whammy']);
    });

    it('takes the name along when a target is rewired', () => {
      useConfigStore.getState().addPinLabel(27, 'My whammy');
      setTargetPin(GUITAR_TARGETS.WHAMMY, 27, true);
      setTargetPin(GUITAR_TARGETS.WHAMMY, 28, true);
      expect(labelOn(27)).toBeUndefined();
      expect(labelOn(28)).toBe('My whammy');
    });

    it('labels the turntable base once, however often it runs', () => {
      setUp(proto.SubType.DjHeroTurntable);
      applyBasePinout();
      applyBasePinout();
      expect(labelOn(26)).toBe('Crossfader');
      expect(pinLabels().filter((l) => l.pin === 26)).toHaveLength(1);
    });
  });

  describe('naming a pin from its single input', () => {
    beforeEach(() => setUp(proto.SubType.GuitarHeroGuitar));
    const labelCount = () =>
      Object.values(useConfigStore.getState().guiDevices).filter((l) => l.label?.pin === 27).length;

    it('adds a label for every profile, then edits that same one', () => {
      setPinName(27, 'Whammy');
      expect(pinName(useConfigStore.getState(), 27)).toBe('Whammy');
      setPinName(27, 'Whammy bar');
      expect(pinName(useConfigStore.getState(), 27)).toBe('Whammy bar');
      expect(labelCount()).toBe(1);
      const label = Object.values(useConfigStore.getState().guiDevices)[0];
      expect(label.profiles).toEqual([]);
    });

    it('removes the label when the name is cleared', () => {
      setPinName(27, 'Whammy');
      setPinName(27, '');
      expect(labelCount()).toBe(0);
      expect(pinName(useConfigStore.getState(), 27)).toBe('');
    });

    it('ignores an unpicked pin', () => {
      setPinName(-1, 'Whammy');
      expect(Object.keys(useConfigStore.getState().guiDevices)).toHaveLength(0);
    });

    it('moves the name with the input when its pin changes', () => {
      setTargetPin(GUITAR_TARGETS.WHAMMY, 27, true);
      setPinName(27, 'My whammy');
      const [device] = singleInputs();
      useConfigStore.getState().updateDevice(
        {
          deviceid: device.device.deviceid,
          singleInput: {
            input: { gpio: { pin: 28, analog: true, pinMode: proto.PinMode.Floating } },
          },
        },
        device.id
      );
      labelPin(28, 'My whammy', 27);
      expect(pinName(useConfigStore.getState(), 27)).toBe('');
      expect(pinName(useConfigStore.getState(), 28)).toBe('My whammy');
    });
  });
});
