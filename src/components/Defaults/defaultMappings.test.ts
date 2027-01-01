import { describe, expect, it } from 'vitest';
import { getJoybusInputFilters, getSNESInputFilters } from '@/components/Inputs/inputRegistry';
import { proto } from '@/components/SettingsContext/config';
import {
  BLUETOOTH_HOST_SUBTYPES,
  getAssignmentHostType,
  getBluetoothDefaults,
  getDefaultMappings,
  getGpioDefaults,
  getPs2Defaults,
  getWiiDefaults,
  USB_HOST_SUBTYPES,
} from './defaultMappings';

describe('Classic Controller trigger defaults', () => {
  // The Pro's triggers are ZL / ZR (L / R are its shoulder buttons), the original's are L / R
  it.each([
    [proto.WiiExtType.WiiClassicController, false],
    [proto.WiiExtType.WiiClassicControllerPro, true],
    [undefined, false],
  ])('uses one combined input per trigger for extension %s', (wiiExtType, pro) => {
    const mappings = getWiiDefaults(proto.SubType.Gamepad, 2, { wiiExtType });

    for (const [button, axis] of [
      [
        pro ? proto.WiiButtonType.WiiButtonClassicZl : proto.WiiButtonType.WiiButtonClassicLt,
        proto.GamepadAxisType.Gamepad_LeftTrigger,
      ],
      [
        pro ? proto.WiiButtonType.WiiButtonClassicZr : proto.WiiButtonType.WiiButtonClassicRt,
        proto.GamepadAxisType.Gamepad_RightTrigger,
      ],
    ]) {
      const triggerMappings = mappings.filter((mapping) => mapping.mapping?.gamepadAxis === axis);
      expect(triggerMappings).toEqual([
        {
          input: { wiiButton: { button, deviceid: 2 } },
          mapping: { gamepadAxis: axis },
          min: 0,
          max: 65535,
        },
      ]);
      expect(
        mappings.filter((mapping) => mapping.input?.wiiButton?.button === button)
      ).toHaveLength(1);
    }
    expect(
      mappings.some(
        (mapping) =>
          mapping.input?.wiiAxis?.axis === proto.WiiAxisType.WiiAxisClassicLeftTrigger ||
          mapping.input?.wiiAxis?.axis === proto.WiiAxisType.WiiAxisClassicRightTrigger
      )
    ).toBe(false);
  });
});

describe('Dancepad defaults', () => {
  it('maps PS2 D-pad directions and corner face buttons', () => {
    const mappings = getPs2Defaults(proto.SubType.Dancepad, 2, {
      ps2CntType: proto.PS2ControllerType.PS2ControllerTypeDualshock2,
    });

    expect(
      mappings.map((mapping) => [mapping.input?.ps2Button?.button, mapping.mapping?.gamepadButton])
    ).toEqual([
      [proto.PS2ButtonType.PS2ButtonDpadUp, proto.GamepadButtonType.Gamepad_DpadUp],
      [proto.PS2ButtonType.PS2ButtonDpadDown, proto.GamepadButtonType.Gamepad_DpadDown],
      [proto.PS2ButtonType.PS2ButtonDpadLeft, proto.GamepadButtonType.Gamepad_DpadLeft],
      [proto.PS2ButtonType.PS2ButtonDpadRight, proto.GamepadButtonType.Gamepad_DpadRight],
      [proto.PS2ButtonType.PS2ButtonCross, proto.GamepadButtonType.Gamepad_A],
      [proto.PS2ButtonType.PS2ButtonCircle, proto.GamepadButtonType.Gamepad_B],
      [proto.PS2ButtonType.PS2ButtonTriangle, proto.GamepadButtonType.Gamepad_Y],
      [proto.PS2ButtonType.PS2ButtonSquare, proto.GamepadButtonType.Gamepad_X],
      [proto.PS2ButtonType.PS2ButtonSelect, proto.GamepadButtonType.Gamepad_Back],
      [proto.PS2ButtonType.PS2ButtonStart, proto.GamepadButtonType.Gamepad_Start],
    ]);
    expect(mappings.every((mapping) => mapping.input?.ps2Button?.deviceid === 2)).toBe(true);
  });

  it('maps Wii Classic Controller D-pad directions and face buttons when emulating a dancepad', () => {
    const mappings = getWiiDefaults(proto.SubType.Dancepad, 1, {
      wiiExtType: proto.WiiExtType.WiiClassicController,
    });

    expect(
      mappings.map((mapping) => [mapping.input?.wiiButton?.button, mapping.mapping?.gamepadButton])
    ).toEqual([
      [proto.WiiButtonType.WiiButtonClassicDPadUp, proto.GamepadButtonType.Gamepad_DpadUp],
      [proto.WiiButtonType.WiiButtonClassicDPadDown, proto.GamepadButtonType.Gamepad_DpadDown],
      [proto.WiiButtonType.WiiButtonClassicDPadLeft, proto.GamepadButtonType.Gamepad_DpadLeft],
      [proto.WiiButtonType.WiiButtonClassicDPadRight, proto.GamepadButtonType.Gamepad_DpadRight],
      [proto.WiiButtonType.WiiButtonClassicA, proto.GamepadButtonType.Gamepad_A],
      [proto.WiiButtonType.WiiButtonClassicB, proto.GamepadButtonType.Gamepad_B],
      [proto.WiiButtonType.WiiButtonClassicY, proto.GamepadButtonType.Gamepad_Y],
      [proto.WiiButtonType.WiiButtonClassicX, proto.GamepadButtonType.Gamepad_X],
      [proto.WiiButtonType.WiiButtonClassicMinus, proto.GamepadButtonType.Gamepad_Back],
      [proto.WiiButtonType.WiiButtonClassicPlus, proto.GamepadButtonType.Gamepad_Start],
    ]);
    expect(mappings.every((mapping) => mapping.input?.wiiButton?.deviceid === 1)).toBe(true);
  });
});

describe('DJ Hero turntable defaults', () => {
  it('includes all face buttons and d-pad directions', () => {
    const mappings = getDefaultMappings('gpio', proto.SubType.DjHeroTurntable);

    expect(
      mappings.map((mapping) => mapping.mapping?.gamepadButton).filter((button) => button != null)
    ).toEqual([
      proto.GamepadButtonType.Gamepad_A,
      proto.GamepadButtonType.Gamepad_B,
      proto.GamepadButtonType.Gamepad_X,
      proto.GamepadButtonType.Gamepad_Y,
      proto.GamepadButtonType.Gamepad_DpadUp,
      proto.GamepadButtonType.Gamepad_DpadDown,
      proto.GamepadButtonType.Gamepad_DpadLeft,
      proto.GamepadButtonType.Gamepad_DpadRight,
      proto.GamepadButtonType.Gamepad_Back,
      proto.GamepadButtonType.Gamepad_Start,
      proto.GamepadButtonType.Gamepad_Guide,
    ]);
  });
});

describe('wheel defaults', () => {
  it('centres the steering and rests the pedals at 0', () => {
    const mappings = getDefaultMappings('gpio', proto.SubType.Wheel);

    expect(
      mappings
        .filter((mapping) => mapping.mapping?.wheelAxis != null)
        .map((mapping) => [mapping.mapping?.wheelAxis, mapping.center])
    ).toEqual([
      [proto.WheelAxisType.Wheel_Steering, 32767],
      [proto.WheelAxisType.Wheel_Accelerator, 0],
      [proto.WheelAxisType.Wheel_Brake, 0],
      [proto.WheelAxisType.Wheel_Clutch, 0],
    ]);
    // the wheel's own axes replace the gamepad's
    expect(mappings.some((mapping) => mapping.mapping?.gamepadAxis != null)).toBe(false);
  });
});

// An axis output driven by a digital input needs a pressed value, and an analog one needs a
// range: with neither, the firmware calibrates against 0-0 and the axis never moves.
const isAxisOutput = (m: proto.IMapping) =>
  Object.entries(m.mapping ?? {}).some(([k, v]) => k.endsWith('Axis') && v != null);
const calibrated = (m: proto.IMapping) => m.pressed != null || (m.max ?? 0) > (m.min ?? 0);

describe('drum defaults', () => {
  const wiiDrums = { wiiExtType: proto.WiiExtType.WiiGuitarHeroDrums };
  it.each(['midiSerial', 'bhDrum', 'worldTourDrum'])(
    'holds both Rock Band kick pedals for %s MIDI hits',
    (deviceType) => {
      const kicks = getDefaultMappings(deviceType, proto.SubType.RockBandDrums, 1).filter(
        (m) => m.mapping?.rbDrumButton != null
      );
      expect(kicks.map((m) => [m.input?.midi?.midiNote?.note, m.mapping?.rbDrumButton])).toEqual([
        [36, proto.RockBandDrumsButtonType.RockBandDrums_Kick1Pedal],
        [35, proto.RockBandDrumsButtonType.RockBandDrums_Kick1Pedal],
        [33, proto.RockBandDrumsButtonType.RockBandDrums_Kick1Pedal],
        // the hi-hat pedal, fully or part way down
        [44, proto.RockBandDrumsButtonType.RockBandDrums_Kick2Pedal],
        [23, proto.RockBandDrumsButtonType.RockBandDrums_Kick2Pedal],
      ]);
      for (const kick of kicks) {
        expect(kick.debounce).toBe(30);
        expect(kick.input?.midi?.deviceid).toBe(1);
      }
    }
  );
  for (const subType of [proto.SubType.RockBandDrums, proto.SubType.GuitarHeroDrums]) {
    const name = proto.SubType[subType];
    it(`calibrates every Wii drum axis for ${name}`, () => {
      const axes = getDefaultMappings('wii', subType, 1, wiiDrums).filter(isAxisOutput);
      expect(axes.length).toBeGreaterThan(0);
      expect(axes.filter((m) => !calibrated(m))).toEqual([]);
    });
    it(`reads Wii ${name} pads from the kit's MIDI stream`, () => {
      const pads = getDefaultMappings('wii', subType, 1, wiiDrums).filter(
        (m) => m.mapping?.rbDrumAxis != null || m.mapping?.ghDrumAxis != null
      );
      expect(pads.length).toBeGreaterThan(0);
      for (const pad of pads) {
        expect(pad.input?.midi?.sourceType).toBe(proto.MidiInputSourceType.MidiInputSourceType_Wii);
        expect(pad.input?.midi?.deviceid).toBe(1);
      }
    });
    it(`holds MIDI drum hits for ${name}`, () => {
      const pads = getDefaultMappings('midiSerial', subType, 1).filter(
        (m) => m.input?.midi?.midiNote && isAxisOutput(m)
      );
      expect(pads.length).toBeGreaterThan(0);
      for (const pad of pads) {
        expect(calibrated(pad)).toBe(true);
        expect(pad.debounce).toBeGreaterThan(0);
        expect(pad.peakBased).toBe(true);
      }
    });
  }
});

describe('USB host tilt defaults', () => {
  it('centres tilt, as every host guitar rests in the middle when horizontal', () => {
    for (const subType of [
      proto.SubType.GuitarHeroGuitar,
      proto.SubType.RockBandGuitar,
      proto.SubType.LiveGuitar,
      proto.SubType.ProGuitarMustang,
    ]) {
      const tilt = getDefaultMappings('usbHost', subType).filter(
        (m) =>
          m.mapping?.ghAxis === proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Tilt ||
          m.mapping?.rbAxis === proto.RockBandGuitarAxisType.RockBandGuitar_Tilt ||
          m.mapping?.ghlAxis === proto.GuitarHeroLiveGuitarAxisType.GuitarHeroLiveGuitar_Tilt ||
          m.mapping?.proAxis === proto.ProGuitarAxisType.ProGuitar_Tilt
      );
      expect(tilt).toHaveLength(1);
      expect(tilt[0].center).toBe(32768);
    }
  });
});

describe('USB host defaults for a different emulated type', () => {
  it('decodes the host as itself but outputs the emulated type', () => {
    const mappings = getDefaultMappings(
      'usbHost',
      proto.SubType.RockBandGuitar,
      3,
      undefined,
      proto.SubType.ProGuitarMustang
    );
    expect(
      mappings.find(
        (m) =>
          m.input?.usbButton?.button?.proButton === proto.ProGuitarButtonType.ProGuitar_SoloBlue
      )?.mapping
    ).toEqual({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloBlue });
    expect(
      mappings.find(
        (m) => m.input?.usbAxis?.axis?.proAxis === proto.ProGuitarAxisType.ProGuitar_Tilt
      )?.mapping
    ).toEqual({ rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Tilt });
    // fret numbers and velocities have no Rock Band guitar equivalent
    expect(mappings.some((m) => m.mapping?.proAxis != null || m.mapping?.proButton != null)).toBe(
      false
    );
    // gamepad outputs work for every type
    expect(
      mappings.find(
        (m) => m.input?.usbButton?.button?.gamepadButton === proto.GamepadButtonType.Gamepad_Start
      )?.mapping
    ).toEqual({ gamepadButton: proto.GamepadButtonType.Gamepad_Start });
  });

  it('reads a wheel by its wheel axes and sends them as gamepad axes on a gamepad', () => {
    const mappings = getDefaultMappings(
      'usbHost',
      proto.SubType.Gamepad,
      3,
      undefined,
      proto.SubType.Wheel
    );
    const output = (wheelAxis: proto.WheelAxisType) =>
      mappings.find((m) => m.input?.usbAxis?.axis?.wheelAxis === wheelAxis)?.mapping;
    expect(output(proto.WheelAxisType.Wheel_Steering)).toEqual({
      gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX,
    });
    expect(output(proto.WheelAxisType.Wheel_Accelerator)).toEqual({
      gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger,
    });
    expect(output(proto.WheelAxisType.Wheel_Brake)).toEqual({
      gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger,
    });
    // a gamepad has nowhere for the clutch
    expect(output(proto.WheelAxisType.Wheel_Clutch)).toBeUndefined();
  });

  it('turns a gamepad host into a wheel on a wheel profile', () => {
    const mappings = getDefaultMappings(
      'bt',
      proto.SubType.Wheel,
      1,
      undefined,
      proto.SubType.Gamepad
    );
    const output = (gamepadAxis: proto.GamepadAxisType) =>
      mappings.find((m) => m.input?.btAxis?.axis?.gamepadAxis === gamepadAxis)?.mapping;
    expect(output(proto.GamepadAxisType.Gamepad_LeftStickX)).toEqual({
      wheelAxis: proto.WheelAxisType.Wheel_Steering,
    });
    expect(output(proto.GamepadAxisType.Gamepad_RightTrigger)).toEqual({
      wheelAxis: proto.WheelAxisType.Wheel_Accelerator,
    });
    // the other stick has no wheel equivalent, so it stays a gamepad axis
    expect(output(proto.GamepadAxisType.Gamepad_RightStickX)).toEqual({
      gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickX,
    });
  });

  it('maps solo frets to tap frets on a Guitar Hero guitar', () => {
    const mappings = getDefaultMappings(
      'bt',
      proto.SubType.GuitarHeroGuitar,
      1,
      undefined,
      proto.SubType.RockBandGuitar
    );
    expect(
      mappings.find(
        (m) =>
          m.input?.btButton?.button?.rbButton ===
          proto.RockBandGuitarButtonType.RockBandGuitar_SoloRed
      )?.mapping
    ).toEqual({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapRed });
    // Guitar Hero guitars have no pickup selector
    expect(mappings.some((m) => m.mapping?.rbAxis != null)).toBe(false);
  });

  it('maps a pro keyboard to a KeyboardMania controller', () => {
    const mappings = getDefaultMappings(
      'usbHost',
      proto.SubType.KeyboardMania,
      2,
      undefined,
      proto.SubType.ProKeys
    );
    // keys are read as a button range from the pro keyboard, and only two octaves fit
    expect(
      mappings.find((m) => m.input?.usbButton?.button?.proKeyMultiple != null)?.mapping
    ).toEqual({ proKeyMultiple: 24 });
    expect(
      mappings.find(
        (m) => m.input?.usbButton?.button?.gamepadButton === proto.GamepadButtonType.Gamepad_Start
      )?.mapping
    ).toEqual({ kbmButton: proto.KeyboardManiaButtonType.KeyboardMania_Start });
    expect(
      mappings.find(
        (m) => m.input?.usbButton?.button?.gamepadButton === proto.GamepadButtonType.Gamepad_Back
      )?.mapping
    ).toEqual({ kbmButton: proto.KeyboardManiaButtonType.KeyboardMania_Select });
    // KeyboardMania has no gamepad report, so nothing is left writing into one
    expect(
      mappings.every((m) => m.mapping?.kbmButton != null || m.mapping?.proKeyMultiple != null)
    ).toBe(true);
  });

  it('keeps everything when the host matches the emulated type', () => {
    const mappings = getDefaultMappings('usbHost', proto.SubType.ProGuitarMustang, 0);
    expect(
      mappings.every((m) => m.mapping === (m.input?.usbButton?.button ?? m.input?.usbAxis?.axis))
    ).toBe(true);
    expect(mappings.length).toBeGreaterThan(20);
  });
});

describe('keyboard host defaults', () => {
  it('passes every key through to a keyboard profile', () => {
    expect(
      getDefaultMappings(
        'usbHost',
        proto.SubType.KeyboardMouse,
        2,
        undefined,
        proto.SubType.KeyboardMouse
      )
    ).toEqual([
      {
        mapping: { keyboardPassthrough: true },
        input: { usbButton: { deviceid: 2, button: { keyboardPassthrough: true } } },
      },
    ]);
  });

  it('maps nothing for other profiles', () => {
    expect(
      getDefaultMappings(
        'usbHost',
        proto.SubType.Gamepad,
        2,
        undefined,
        proto.SubType.KeyboardMouse
      )
    ).toEqual([]);
  });
});

// What the Rock Band 3 MIDI Pro Adapter (and RPCS3's emulation of it, rpcs3/Emu/Io/RB3Midi*.cpp) reads,
// so Santroller reads a MIDI instrument the same way
describe('Guitar Hero kit MIDI', () => {
  it("reads each pad from the kit's own note, which no other pad shares", () => {
    const pads = getDefaultMappings('midiSerial', proto.SubType.GuitarHeroDrums, 1);
    const axis = proto.GuitarHeroDrumsAxisType;
    const own: [number, proto.GuitarHeroDrumsAxisType][] = [
      [38, axis.GuitarHeroDrums_RedPad],
      [46, axis.GuitarHeroDrums_YellowPad],
      [48, axis.GuitarHeroDrums_BluePad],
      [49, axis.GuitarHeroDrums_OrangePad],
      [45, axis.GuitarHeroDrums_GreenPad],
      [36, axis.GuitarHeroDrums_KickPedal],
    ];
    for (const [note, pad] of own) {
      const reading = pads.filter((m) => m.input?.midi?.midiNote?.note === note);
      expect(reading.map((m) => m.mapping?.ghDrumAxis)).toEqual([pad]);
    }
    for (const m of pads) {
      expect(m.input?.midi?.midiNote?.channel).toBe(10);
    }
  });
});

describe('MIDI Pro Adapter layouts', () => {
  const note = (m: proto.IMapping) => m.input?.midi?.midiNote?.note;

  it('reads Pro Keys buttons from the notes below the keys', () => {
    const mappings = getDefaultMappings('midiSerial', proto.SubType.ProKeys, 1);
    const buttons = Object.fromEntries(
      mappings
        .filter((m) => m.mapping?.gamepadButton != null)
        .map((m) => [note(m), m.mapping!.gamepadButton])
    );
    const b = proto.GamepadButtonType;
    expect(buttons).toEqual({
      36: b.Gamepad_Back,
      37: b.Gamepad_Y,
      38: b.Gamepad_DpadLeft,
      39: b.Gamepad_X,
      40: b.Gamepad_DpadRight,
      41: b.Gamepad_DpadUp,
      42: b.Gamepad_B,
      43: b.Gamepad_DpadDown,
      44: b.Gamepad_A,
      46: b.Gamepad_Start,
    });
    const keys = mappings.find((m) => m.mapping?.proKeyMultiple != null)!;
    expect([note(keys), keys.input?.midi?.midiNote?.channel, keys.mapping?.proKeyMultiple]).toEqual(
      [48, 1, 25]
    );
    // everything is on channel 1
    for (const m of mappings) {
      const midi = m.input?.midi;
      expect(
        midi?.midiNote?.channel ?? midi?.midiControlChange?.channel ?? midi?.midiPitchBend?.channel
      ).toBe(1);
    }
  });

  it('takes Pro Keys overdrive from its note, the sustain pedal or the mod wheel', () => {
    const overdrive = getDefaultMappings('midiSerial', proto.SubType.ProKeys, 1).filter(
      (m) => m.mapping?.proKeyboardButton === proto.ProKeyboardButtonType.ProKeyboardOverdrive
    );
    expect(overdrive.map((m) => note(m) ?? `cc${m.input?.midi?.midiControlChange?.cc}`)).toEqual([
      45,
      'cc64',
      'cc1',
    ]);
    for (const cc of overdrive.filter((m) => m.input?.midi?.midiControlChange)) {
      // held past 40
      expect(cc.input?.digitalTrigger).toBe(proto.AnalogToDigitalTriggerType.JoyHigh);
      expect(cc.input?.digitalTriggerValue).toBe(40 << 9);
    }
  });

  it('reads the Pro Keys touch strip from the pitch bend', () => {
    const strip = getDefaultMappings('midiSerial', proto.SubType.ProKeys, 1).filter(
      (m) => m.mapping?.proKeyboardAxis != null
    );
    expect(strip.map((m) => [m.mapping?.proKeyboardAxis, !!m.input?.midi?.midiPitchBend])).toEqual([
      [proto.ProKeyboardAxisType.ProKeyboardTouchPad, true],
    ]);
  });

  it('reads every Rock Band drum note the adapter does', () => {
    const axis = proto.RockBandDrumsAxisType;
    const pads = getDefaultMappings('midiSerial', proto.SubType.RockBandDrums, 1);
    const notesFor = (match: (m: proto.IMapping) => boolean) =>
      pads
        .filter(match)
        .map(note)
        .sort((a, b) => a! - b!);
    const forAxis = (a: proto.RockBandDrumsAxisType) =>
      notesFor((m) => m.mapping?.rbDrumAxis === a);
    expect(forAxis(axis.RockBandDrums_RedPad)).toEqual([31, 34, 37, 38, 39, 40]);
    expect(forAxis(axis.RockBandDrums_YellowPad)).toEqual([48, 50]);
    expect(forAxis(axis.RockBandDrums_YellowCymbal)).toEqual([22, 26, 42, 46, 54]);
    expect(forAxis(axis.RockBandDrums_BluePad)).toEqual([45, 47]);
    expect(forAxis(axis.RockBandDrums_BlueCymbal)).toEqual([51, 53, 56, 59]);
    expect(forAxis(axis.RockBandDrums_GreenPad)).toEqual([41, 43]);
    expect(forAxis(axis.RockBandDrums_GreenCymbal)).toEqual([49, 52, 55, 57]);
    for (const m of pads) {
      expect(m.input?.midi?.midiNote?.channel).toBe(10);
    }
  });
});

describe('MIDI passthrough defaults', () => {
  const passthrough = (deviceid: number, sourceType: proto.MidiInputSourceType) => [
    {
      mapping: { midiPassthrough: true },
      input: { midi: { deviceid, sourceType, midiPassthrough: {} } },
    },
  ];

  it('passes a MIDI input straight through to a MIDI profile', () => {
    for (const type of ['midiSerial', 'bhDrum', 'worldTourDrum']) {
      expect(getDefaultMappings(type, proto.SubType.Midi, 3)).toEqual(
        passthrough(3, proto.MidiInputSourceType.MidiInputSourceType_MIDI)
      );
    }
  });

  it('passes USB and Bluetooth MIDI devices through from their own slots', () => {
    expect(
      getDefaultMappings('usbHost', proto.SubType.Midi, 2, undefined, proto.SubType.Midi)
    ).toEqual(passthrough(2, proto.MidiInputSourceType.MidiInputSourceType_USB));
    expect(getDefaultMappings('bt', proto.SubType.Midi, 4, undefined, proto.SubType.Midi)).toEqual(
      passthrough(4, proto.MidiInputSourceType.MidiInputSourceType_Bluetooth)
    );
  });

  it('passes a Pro instrument on the USB port through, as the MIDI its own MIDI out would play', () => {
    for (const host of [
      proto.SubType.ProKeys,
      proto.SubType.ProGuitarMustang,
      proto.SubType.ProGuitarSquier,
    ]) {
      expect(getDefaultMappings('usbHost', proto.SubType.Midi, 2, undefined, host)).toEqual(
        passthrough(2, proto.MidiInputSourceType.MidiInputSourceType_USB)
      );
    }
    // a gamepad has no MIDI to pass on
    expect(
      getDefaultMappings('usbHost', proto.SubType.Midi, 2, undefined, proto.SubType.Gamepad)
    ).not.toEqual(passthrough(2, proto.MidiInputSourceType.MidiInputSourceType_USB));
  });

  it('still maps a MIDI instrument for other profiles', () => {
    const mappings = getDefaultMappings('midiSerial', proto.SubType.ProKeys, 3);
    expect(mappings.length).toBeGreaterThan(0);
    expect(mappings.some((m) => m.mapping?.midiPassthrough)).toBe(false);
  });
});

describe('Power Gig', () => {
  const { PowerGigGuitar, PowerGigDrum, ProGuitarSquier } = proto.SubType;
  const strings = (mappings: proto.IMapping[]) =>
    mappings.map((m) => m.mapping?.proAxis).filter((axis) => axis != null);
  const allStrings = Array.from({ length: 12 }, (_, i) => i + 1);

  it('guitars default to every string on top of the RB guitar outputs', () => {
    const mappings = getGpioDefaults(PowerGigGuitar);
    expect(strings(mappings)).toEqual(allStrings);
    expect(mappings.length).toBe(getGpioDefaults(proto.SubType.RockBandGuitar).length + 12);
    expect(strings(getGpioDefaults(proto.SubType.RockBandGuitar))).toEqual([]);
  });

  it('drums default to the four pads, without cymbals', () => {
    const axes = getGpioDefaults(PowerGigDrum)
      .map((m) => m.mapping?.rbDrumAxis)
      .filter((axis) => axis != null);
    expect(axes).toHaveLength(4);
    expect(axes).not.toContain(proto.RockBandDrumsAxisType.RockBandDrums_YellowCymbal);
  });

  it('guitars play the strings of a pro guitar on the USB port', () => {
    const mappings = getDefaultMappings('usbHost', PowerGigGuitar, 2, undefined, ProGuitarSquier);
    expect(strings(mappings).sort((a, b) => a - b)).toEqual(allStrings);
  });
});

describe('toy portals', () => {
  const { Skylanders, DisneyInfinity, LegoDimensions, Gamepad } = proto.SubType;

  it('are USB inputs, and Skylanders a Bluetooth one', () => {
    expect(USB_HOST_SUBTYPES).toEqual(
      expect.arrayContaining([Skylanders, DisneyInfinity, LegoDimensions])
    );
    expect(BLUETOOTH_HOST_SUBTYPES).toContain(Skylanders);
    expect(BLUETOOTH_HOST_SUBTYPES).not.toContain(DisneyInfinity);
    expect(BLUETOOTH_HOST_SUBTYPES).not.toContain(LegoDimensions);
  });

  it.each([Skylanders, DisneyInfinity, LegoDimensions])('have nothing to map (%s)', (portal) => {
    expect(getDefaultMappings('gpio', portal)).toEqual([]);
    expect(getDefaultMappings('usbHost', portal, 1, undefined, portal)).toEqual([]);
    expect(getDefaultMappings('usbHost', portal, 1, undefined, Gamepad)).toEqual([]);
    expect(getDefaultMappings('usbHost', Gamepad, 1, undefined, portal)).toEqual([]);
    expect(getBluetoothDefaults(portal)).toEqual([]);
    expect(getBluetoothDefaults(portal, 1, Gamepad)).toEqual([]);
  });
});

describe('host type of an assignment', () => {
  it.each<[proto.IProfileAssignmentInfo | undefined, proto.SubType]>([
    [{ usbType: proto.SubType.Gamepad }, proto.SubType.Gamepad],
    [
      { usbDevice: { vid: 1, pid: 2, subtype: proto.SubType.LiveGuitar } },
      proto.SubType.LiveGuitar,
    ],
    [{ bluetoothType: proto.SubType.RockBandDrums }, proto.SubType.RockBandDrums],
    [{ bluetoothDevice: { vid: 1, pid: 2, subtype: proto.SubType.Taiko } }, proto.SubType.Taiko],
    // any device
    [{ usbDevice: { vid: 1, pid: 2 } }, proto.SubType.DjHeroTurntable],
    [undefined, proto.SubType.DjHeroTurntable],
  ])('reads %o', (assignment, expected) => {
    expect(getAssignmentHostType(assignment, proto.SubType.DjHeroTurntable)).toBe(expected);
  });

  // A gamepad slot on a turntable profile used to get turntable inputs, which a gamepad host
  // reports as 0, pinning the tables at full speed
  it('only reads gamepad inputs from a gamepad slot on a turntable profile', () => {
    const mappings = getDefaultMappings(
      'usbHost',
      proto.SubType.DjHeroTurntable,
      1,
      undefined,
      getAssignmentHostType({ usbType: proto.SubType.Gamepad }, proto.SubType.DjHeroTurntable)
    );
    expect(mappings.length).toBeGreaterThan(0);
    expect(
      mappings.every(
        (m) =>
          m.input?.usbButton?.button?.gamepadButton != null ||
          m.input?.usbAxis?.axis?.gamepadAxis != null
      )
    ).toBe(true);
  });
});

describe('Drawing tablet defaults', () => {
  const { DrawingTablet, DrawsomeTablet, Gamepad, GuitarHeroGuitar } = proto.SubType;
  const { Tablet_PenX, Tablet_PenY, Tablet_PenPressure } = proto.TabletAxisType;
  const { Tablet_PenDetected } = proto.TabletButtonType;
  const uDraw = { wiiExtType: proto.WiiExtType.WiiThqUdrawTablet };
  const drawsome = { wiiExtType: proto.WiiExtType.WiiUbisoftDrawsomeTablet };
  const range = (mappings: proto.IMapping[], tabletAxis: proto.TabletAxisType) => {
    const mapping = mappings.find((m) => m.mapping?.tabletAxis === tabletAxis);
    return [mapping?.min, mapping?.max];
  };

  it('scales the Wii tablets to their drawing area, from the top left', () => {
    const u = getWiiDefaults(DrawingTablet, 1, uDraw);
    expect(range(u, Tablet_PenX)).toEqual([0x56, 0x7a5]);
    expect(range(u, Tablet_PenY)).toEqual([0x5a5, 0x5e]);
    expect(range(u, Tablet_PenPressure)).toEqual([0x10, 505]);
    const d = getWiiDefaults(DrawingTablet, 1, drawsome);
    expect(range(d, Tablet_PenX)).toEqual([0, 0x27ff]);
    expect(range(d, Tablet_PenY)).toEqual([0, 0x15ff]);
    for (const mappings of [u, d]) {
      expect(mappings.some((m) => m.mapping?.tabletButton === Tablet_PenDetected)).toBe(true);
    }
  });

  it('centres the stick while the pen of a Wii tablet is lifted', () => {
    for (const status of [uDraw, drawsome]) {
      const y = getWiiDefaults(Gamepad, 1, status).find(
        (m) => m.mapping?.gamepadAxis === proto.GamepadAxisType.Gamepad_LeftStickY
      )!;
      expect(y.input?.shifted?.shift?.wiiButton).toBeTruthy();
      // up is the max on a stick, and only the Drawsome counts down from the top
      expect(y.max! < y.min!).toBe(status === drawsome);
    }
  });

  it.each(['usbHost', 'bt'])('passes a tablet on %s through as a pen', (device) => {
    const mappings = getDefaultMappings(device, DrawingTablet, 1);
    const has = (output: proto.IOutput) =>
      mappings.some(
        (m) =>
          (output.tabletAxis != null && m.mapping?.tabletAxis === output.tabletAxis) ||
          (output.gamepadButton != null && m.mapping?.gamepadButton === output.gamepadButton)
      );
    for (const tabletAxis of [Tablet_PenX, Tablet_PenY, Tablet_PenPressure]) {
      expect(has({ tabletAxis })).toBe(true);
    }
    // the PS3 and 360 uDraw have buttons for their menus
    expect(has({ gamepadButton: proto.GamepadButtonType.Gamepad_Start })).toBe(true);
    expect(mappings.some((m) => m.mapping?.tabletButton === Tablet_PenDetected)).toBe(true);
  });

  it('reads a tablet as a gamepad for anything else', () => {
    for (const emulated of [Gamepad, GuitarHeroGuitar]) {
      const mappings = getDefaultMappings('usbHost', emulated, 1, undefined, DrawingTablet);
      expect(
        mappings.some(
          (m) => m.input?.usbAxis?.axis?.gamepadAxis === proto.GamepadAxisType.Gamepad_RightTrigger
        )
      ).toBe(true);
      expect(mappings.some((m) => m.mapping?.tabletAxis || m.mapping?.tabletButton)).toBe(false);
      // it has an accelerometer, but no gyro or touchpad to read
      const reads = (gamepadAxis: proto.GamepadAxisType) =>
        mappings.some((m) => m.input?.usbAxis?.axis?.gamepadAxis === gamepadAxis);
      expect(reads(proto.GamepadAxisType.Gamepad_AccelX)).toBe(true);
      expect(reads(proto.GamepadAxisType.Gamepad_GyroX)).toBe(false);
      expect(reads(proto.GamepadAxisType.Gamepad_Touch1X)).toBe(false);
    }
  });

  it('maps a Drawsome the same way as a uDraw', () => {
    for (const status of [uDraw, drawsome]) {
      expect(getWiiDefaults(DrawsomeTablet, 1, status)).toEqual(
        getWiiDefaults(DrawingTablet, 1, status)
      );
    }
    for (const host of [DrawingTablet, Gamepad]) {
      expect(getDefaultMappings('usbHost', DrawsomeTablet, 1, undefined, host)).toEqual(
        getDefaultMappings('usbHost', DrawingTablet, 1, undefined, host)
      );
    }
  });

  it('moves the pen with a gamepad, up being the top', () => {
    const mappings = getDefaultMappings('usbHost', DrawingTablet, 1, undefined, Gamepad);
    expect(range(mappings, Tablet_PenX)).toEqual([0, 65535]);
    expect(range(mappings, Tablet_PenY)).toEqual([65535, 0]);
    // the only gamepad axes a tablet has are its accelerometer's
    const { Gamepad_AccelX, Gamepad_AccelY, Gamepad_AccelZ } = proto.GamepadAxisType;
    expect(mappings.flatMap((m) => m.mapping?.gamepadAxis ?? [])).toEqual([
      Gamepad_AccelX,
      Gamepad_AccelY,
      Gamepad_AccelZ,
    ]);
  });
});

describe('SNES and N64 / GameCube defaults', () => {
  const { Gamepad, KeyboardMouse } = proto.SubType;
  const S = proto.SNESControllerType;
  const snes = (snesCntType: proto.SNESControllerType, subType = Gamepad) =>
    getDefaultMappings('snes', subType, 1, { snesCntType });
  const joybus = (joybusCntType: proto.JoybusControllerType) =>
    getDefaultMappings('joybus', Gamepad, 1, { joybusCntType });
  const n64 = joybus(proto.JoybusControllerType.JoybusControllerN64);
  const gamecube = joybus(proto.JoybusControllerType.JoybusControllerGameCube);

  // What calibrate_axis in the firmware's calibration.hpp makes of a raw stick value
  const stick = (m: proto.IMapping, raw: number) => {
    const [min, max, center] = [m.min!, m.max!, m.center!];
    const inverted = min > max;
    const value =
      raw < center !== inverted
        ? ((raw - min) / (center - min)) * 32767
        : 32767 + ((raw - center) / (max - center)) * 32768;
    return Math.min(65535, Math.max(0, Math.round(value)));
  };
  const onAxis = (mappings: proto.IMapping[], axis: proto.GamepadAxisType) =>
    mappings.filter((m) => m.mapping.gamepadAxis === axis);

  it('only maps what each controller has', () => {
    for (const [type, mappings] of [
      [S.SNESControllerSNES, snes(S.SNESControllerSNES)],
      [S.SNESControllerNES, snes(S.SNESControllerNES)],
      [S.SNESControllerMouse, snes(S.SNESControllerMouse)],
    ] as const) {
      const filters = getSNESInputFilters(type);
      for (const { input } of mappings) {
        expect(
          input.snesButton
            ? filters.button(proto.SNESButtonType[input.snesButton.button])
            : filters.axis(proto.SNESAxisType[input.snesAxis!.axis])
        ).toBe(true);
      }
    }
    for (const [type, mappings] of [
      [proto.JoybusControllerType.JoybusControllerN64, n64],
      [proto.JoybusControllerType.JoybusControllerGameCube, gamecube],
    ] as const) {
      const filters = getJoybusInputFilters(type);
      for (const { input } of mappings.filter((m) => m.input.joybusButton)) {
        expect(filters.button(proto.JoybusButtonType[input.joybusButton!.button])).toBe(true);
      }
    }
    expect(snes(S.SNESControllerSNES)).toHaveLength(12);
    expect(snes(S.SNESControllerNES)).toHaveLength(8);
  });

  it('gives every stick its full range and rest', () => {
    const { Gamepad_LeftStickX, Gamepad_LeftStickY, Gamepad_RightStickX } = proto.GamepadAxisType;
    for (const [mappings, range] of [
      [n64, 80],
      [gamecube, 88],
    ] as const) {
      for (const axis of [Gamepad_LeftStickX, Gamepad_LeftStickY]) {
        const [m] = onAxis(mappings, axis);
        expect(stick(m, (128 - range) << 8)).toBe(0);
        expect(stick(m, 0x8000)).toBe(32767);
        expect(stick(m, (128 + range) << 8)).toBe(65535);
      }
    }
    // the C buttons read as a stick at its ends
    const [c] = onAxis(n64, Gamepad_RightStickX);
    expect([0, 0x8000, 65535].map((raw) => stick(c, raw))).toEqual([0, 32767, 65535]);
  });

  it("presses GameCube triggers fully at their click, after the analog part's mapping", () => {
    for (const axis of [
      proto.GamepadAxisType.Gamepad_LeftTrigger,
      proto.GamepadAxisType.Gamepad_RightTrigger,
    ]) {
      const [analog, click] = onAxis(gamecube, axis);
      expect(analog.input.joybusAxis).toBeDefined();
      expect(click.input.joybusButton).toBeDefined();
    }
  });

  it('moves a pointer with a SNES mouse, or a stick the right way up', () => {
    const pointer = snes(S.SNESControllerMouse, KeyboardMouse);
    expect(pointer.map((m) => m.mapping)).toEqual([
      { mouseAxis: proto.MouseAxisType.Mouse_MoveX },
      { mouseAxis: proto.MouseAxisType.Mouse_MoveY },
      { mouseButton: proto.MouseButtonType.Mouse_Left },
      { mouseButton: proto.MouseButtonType.Mouse_Right },
    ]);
    // up is low on the mouse: low for a pointer, high for a stick
    expect(stick(pointer[1], 0)).toBe(0);
    const [y] = onAxis(snes(S.SNESControllerMouse), proto.GamepadAxisType.Gamepad_LeftStickY);
    expect([0, 127 << 8, 65535].map((raw) => stick(y, raw))).toEqual([65535, 32767, 0]);
  });
});
