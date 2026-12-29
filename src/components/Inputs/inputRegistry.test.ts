import { describe, expect, it } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import {
  createSlotInput,
  getAssignmentSlotIds,
  getAssignmentTriggerIds,
  getJoybusInputFilters,
  getProfileSlotForInput,
  getProfileSlotKey,
  getProfileSlotLabel,
  getProfileSlots,
  getPS2InputFilters,
  getSelectedInput,
  getSNESInputFilters,
  getWiiInputFilters,
  inputUsesDevice,
  isAnalogInput,
  isDrumInput,
  isSelectablePS2Axis,
  isSelectableWiiAxis,
  withSlotMidiChannel,
} from './inputRegistry';

describe('PS2 axis choices', () => {
  it('hides pressure axes for new mappings but keeps an existing selection', () => {
    const pressure = 'PS2AxisDualshock2Cross';
    expect(isSelectablePS2Axis(pressure)).toBe(false);
    expect(isSelectablePS2Axis(pressure, pressure)).toBe(true);
    expect(isSelectablePS2Axis('PS2AxisLeftStickX')).toBe(true);
  });
});

describe('PS2 input choices by controller type', () => {
  it('offers everything when the controller type is unknown', () => {
    const filters = getPS2InputFilters([proto.PS2ControllerType.PS2ControllerTypeUnknown]);
    expect(filters.button('PS2ButtonGuitarGreen')).toBe(true);
    expect(filters.button('PS2ButtonPopN1')).toBe(true);
    expect(filters.axis('PS2AxisLeftStickX')).toBe(true);
    expect(filters.axis('PS2AxisDualshock2Cross')).toBe(false);
  });

  it("only offers the pop'n buttons plus select and start for pop'n pads", () => {
    const filters = getPS2InputFilters([proto.PS2ControllerType.PS2ControllerTypePopNMusic]);
    expect(filters.button('PS2ButtonPopN9')).toBe(true);
    expect(filters.button('PS2ButtonStart')).toBe(true);
    expect(filters.button('PS2ButtonTriangle')).toBe(false);
    expect(filters.button('PS2ButtonDpadLeft')).toBe(false);
    expect(filters.button('PS2ButtonGuitarGreen')).toBe(false);
    expect(filters.axis('PS2AxisLeftStickX')).toBe(false);
  });

  it('keeps GuitarFreaks and guitar hero guitar buttons apart', () => {
    const gf = getPS2InputFilters([proto.PS2ControllerType.PS2ControllerTypeGuitarFreaks]);
    expect(gf.button('PS2ButtonGuitarFreaksPick')).toBe(true);
    expect(gf.button('PS2ButtonGuitarGreen')).toBe(false);
    expect(gf.button('PS2ButtonDpadLeft')).toBe(false);
    const gh = getPS2InputFilters([proto.PS2ControllerType.PS2ControllerTypeGuitar]);
    expect(gh.button('PS2ButtonGuitarGreen')).toBe(true);
    expect(gh.button('PS2ButtonGuitarFreaksPick')).toBe(false);
  });

  it('offers drum pads but not the identifier dpad for a DrumMania kit', () => {
    const dm = getPS2InputFilters([proto.PS2ControllerType.PS2ControllerTypeDrumMania]);
    expect(dm.button('PS2ButtonDrumManiaBassPedal')).toBe(true);
    expect(dm.button('PS2ButtonStart')).toBe(true);
    expect(dm.button('PS2ButtonDpadUp')).toBe(false);
    expect(dm.button('PS2ButtonGuitarFreaksPick')).toBe(false);
  });

  it('offers Taiko drum inputs for a digital pad', () => {
    const digital = getPS2InputFilters([proto.PS2ControllerType.PS2ControllerTypeDigital]);
    expect(digital.button('PS2ButtonTaikoRimLeft')).toBe(true);
  });

  it('keeps an existing selection even when it does not fit the controller', () => {
    const filters = getPS2InputFilters([proto.PS2ControllerType.PS2ControllerTypePopNMusic]);
    expect(filters.button('PS2ButtonTriangle', 'PS2ButtonTriangle')).toBe(true);
  });

  it('combines the inputs of every controller type a slot accepts', () => {
    const filters = getPS2InputFilters([
      proto.PS2ControllerType.PS2ControllerTypeGuitar,
      proto.PS2ControllerType.PS2ControllerTypeDualshock2,
    ]);
    expect(filters.button('PS2ButtonGuitarGreen')).toBe(true);
    expect(filters.button('PS2ButtonCross')).toBe(true);
    expect(filters.axis('PS2AxisGuitarWhammy')).toBe(true);
    expect(filters.axis('PS2AxisLeftStickX')).toBe(true);
    // pressure axes stay hidden for new mappings even on a DS2
    expect(filters.axis('PS2AxisDualshock2Cross')).toBe(false);
    expect(filters.button('PS2ButtonMouseLeft')).toBe(false);
  });
});

describe('SNES input choices by controller type', () => {
  it('offers everything until a controller is detected', () => {
    const filters = getSNESInputFilters(proto.SNESControllerType.SNESControllerNone);
    expect(filters.button('SNESButtonX')).toBe(true);
    expect(filters.button('SNESButtonMouseLeft')).toBe(true);
    expect(filters.axis('SNESAxisMouseX')).toBe(true);
  });

  it('only offers the NES buttons for a NES pad', () => {
    const filters = getSNESInputFilters(proto.SNESControllerType.SNESControllerNES);
    expect(filters.button('SNESButtonA')).toBe(true);
    expect(filters.button('SNESButtonX')).toBe(false);
    expect(filters.axis('SNESAxisMouseX')).toBe(false);
    expect(filters.button('SNESButtonX', 'SNESButtonX')).toBe(true);
  });

  it('only offers the mouse inputs for a SNES mouse', () => {
    const filters = getSNESInputFilters(proto.SNESControllerType.SNESControllerMouse);
    expect(filters.button('SNESButtonMouseRight')).toBe(true);
    expect(filters.button('SNESButtonB')).toBe(false);
    expect(filters.axis('SNESAxisMouseY')).toBe(true);
  });
});

describe('Joybus input choices by controller type', () => {
  it('hides the buttons the detected controller does not have', () => {
    const n64 = getJoybusInputFilters(proto.JoybusControllerType.JoybusControllerN64);
    expect(n64.button('JoybusButtonX')).toBe(false);
    expect(n64.button('JoybusButtonCUp')).toBe(true);
    const gc = getJoybusInputFilters(proto.JoybusControllerType.JoybusControllerGameCube);
    expect(gc.button('JoybusButtonX')).toBe(true);
    expect(gc.button('JoybusButtonCUp')).toBe(false);
    expect(gc.button('JoybusButtonCUp', 'JoybusButtonCUp')).toBe(true);
  });
});

describe('Wii axis choices', () => {
  it('hides Classic trigger axes for new mappings but keeps existing selections', () => {
    for (const trigger of ['WiiAxisClassicLeftTrigger', 'WiiAxisClassicRightTrigger']) {
      expect(isSelectableWiiAxis(trigger)).toBe(false);
      expect(isSelectableWiiAxis(trigger, trigger)).toBe(true);
    }
    expect(isSelectableWiiAxis('WiiAxisClassicLeftStickX')).toBe(true);
  });
});

describe('Wii input choices by extension', () => {
  const names = (e: object) => Object.keys(e).filter((key) => isNaN(Number(key)));
  const axes = names(proto.WiiAxisType);
  const buttons = names(proto.WiiButtonType);

  it('only offers a Guitar Hero guitar its own inputs', () => {
    const filters = getWiiInputFilters([proto.WiiExtType.WiiGuitarHeroGuitar]);
    expect(axes.filter((key) => filters.axis(key))).toEqual([
      'WiiAxisGuitarJoystickX',
      'WiiAxisGuitarJoystickY',
      'WiiAxisGuitarWhammy',
    ]);
    const offered = buttons.filter((key) => filters.button(key));
    expect(offered.every((key) => key.startsWith('WiiButtonGuitar'))).toBe(true);
    expect(offered).toContain('WiiButtonGuitarTapOrange');
    expect(offered).toContain('WiiButtonGuitarPedal');
  });

  it('keeps an existing selection from another extension', () => {
    const filters = getWiiInputFilters([proto.WiiExtType.WiiGuitarHeroGuitar]);
    expect(filters.axis('WiiAxisClassicLeftStickX', 'WiiAxisClassicLeftStickX')).toBe(true);
    expect(filters.button('WiiButtonClassicHome', 'WiiButtonClassicHome')).toBe(true);
  });

  it('keeps hiding Classic trigger axes for a Classic Controller', () => {
    const filters = getWiiInputFilters([proto.WiiExtType.WiiClassicControllerPro]);
    expect(filters.axis('WiiAxisClassicLeftStickX')).toBe(true);
    expect(filters.axis('WiiAxisClassicLeftTrigger')).toBe(false);
    expect(filters.button('WiiButtonClassicLt')).toBe(true);
    expect(filters.button('WiiButtonGuitarGreen')).toBe(false);
  });

  it('tells drums and Drawsome apart', () => {
    const drums = getWiiInputFilters([proto.WiiExtType.WiiGuitarHeroDrums]);
    expect(axes.filter((key) => drums.axis(key))).toEqual([
      'WiiAxisDrumJoystickX',
      'WiiAxisDrumJoystickY',
    ]);
    const drawsome = getWiiInputFilters([proto.WiiExtType.WiiUbisoftDrawsomeTablet]);
    expect(
      axes.filter((key) => drawsome.axis(key)).every((key) => key.startsWith('WiiAxisDrawsome'))
    ).toBe(true);
    expect(buttons.filter((key) => drawsome.button(key))).toEqual(['WiiButtonDrawsomePenDetected']);
  });

  it('offers everything when the extension is unknown', () => {
    for (const types of [[], [proto.WiiExtType.WiiNoExtension], [proto.WiiExtType.WiiMotionPlus]]) {
      const filters = getWiiInputFilters(types);
      expect(filters.button('WiiButtonClassicHome')).toBe(true);
      expect(filters.axis('WiiAxisGuitarWhammy')).toBe(true);
      expect(filters.axis('WiiAxisClassicLeftTrigger')).toBe(false);
    }
  });
});

describe('isDrumInput', () => {
  it('treats MIDI channel 10 as percussion', () => {
    expect(isDrumInput({ midi: { midiNote: { note: 38, channel: 10 }, deviceid: 0 } })).toBe(true);
    expect(isDrumInput({ midi: { midiNote: { note: 38, channel: 1 }, deviceid: 0 } })).toBe(false);
  });

  it('reads a shifted input as its primary input', () => {
    const pedal: proto.IInput = {
      gpio: { pin: 27, pinMode: proto.PinMode.Floating, analog: true },
    };
    const cymbal: proto.IInput = { midi: { midiNote: { note: 49, channel: 10 }, deviceid: 0 } };
    expect(isDrumInput({ shifted: { input: cymbal, shift: pedal } })).toBe(true);
    expect(isAnalogInput({ shifted: { input: cymbal, shift: pedal } })).toBe(true);
    const fret: proto.IInput = { gpio: { pin: 2, pinMode: proto.PinMode.PullUp, analog: false } };
    expect(isDrumInput({ shifted: { input: fret, shift: pedal } })).toBe(false);
    expect(isAnalogInput({ shifted: { input: fret, shift: pedal } })).toBe(false);
  });
});

describe('mapped input trigger metadata', () => {
  it('does not treat trigger settings as the selected input', () => {
    const input: proto.IInput = {
      gpio: { pin: 26, pinMode: proto.PinMode.Floating, analog: true },
      digitalTrigger: proto.AnalogToDigitalTriggerType.JoyHigh,
      digitalTriggerValue: 40000,
    };
    expect(getSelectedInput(input)?.kind).toBe('gpio');
    expect(isAnalogInput(input)).toBe(true);
    expect(
      getSelectedInput({
        digitalTrigger: proto.AnalogToDigitalTriggerType.JoyHigh,
      })
    ).toBeUndefined();
  });
});

describe('MIDI slots', () => {
  const profile: proto.IProfile = {
    opts: {
      uid: 1,
      name: 'Test',
      faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
      deviceToEmulate: proto.SubType.Gamepad,
      deviceSlotIdVersion: 1,
    },
    assignments: [
      {
        assignments: [
          { consoleType: { consoleType: null } },
          { midiChannel: 4 },
          { usbType: proto.SubType.Gamepad },
        ],
      },
    ],
  };

  it('uses the assignment index as the slot and its MIDI channel for new inputs', () => {
    const slots = getProfileSlots(profile);
    expect(slots.map((slot) => slot.slotId)).toEqual([1, 1]);
    expect(createSlotInput(slots[0], { axis: false, button: true })).toEqual({
      midi: {
        deviceid: 1,
        sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
        midiNote: { note: 1, channel: 4 },
      },
    });
  });

  it('uses the PS1/PS2 assignment as a slot-backed controller input', () => {
    const psxProfile: proto.IProfile = {
      ...profile,
      assignments: [
        {
          assignments: [
            { consoleType: { consoleType: null } },
            { ps2Cnt: proto.PS2ControllerType.PS2ControllerTypeGuitar },
          ],
        },
      ],
    };
    const [slot] = getProfileSlots(psxProfile).filter((entry) => entry.deviceKind === 'psx');

    expect(slot.slotId).toBe(1);
    expect(createSlotInput(slot, { axis: false, button: true })).toEqual({
      ps2Button: {
        button: proto.PS2ButtonType.PS2ButtonCross,
        deviceid: 1,
      },
    });
  });

  it('uses SNES and joybus assignments as slot-backed controller inputs', () => {
    const padProfile: proto.IProfile = {
      ...profile,
      assignments: [
        {
          assignments: [
            { consoleType: { consoleType: null } },
            { snesCnt: proto.SNESControllerType.SNESControllerSNES },
            { joybusCnt: proto.JoybusControllerType.JoybusControllerGameCube },
          ],
        },
      ],
    };
    const slots = getProfileSlots(padProfile);
    const snes = slots.find((entry) => entry.deviceKind === 'snes')!;
    const joybus = slots.find((entry) => entry.deviceKind === 'joybus')!;

    // Each kind is numbered on its own
    expect(snes.slotId).toBe(1);
    expect(joybus.slotId).toBe(1);
    const snesInput = createSlotInput(snes, { axis: false, button: true })!;
    const joybusInput = createSlotInput(joybus, { axis: false, button: true })!;
    expect(snesInput.snesButton?.deviceid).toBe(1);
    expect(joybusInput.joybusButton?.deviceid).toBe(1);
    expect(getProfileSlotForInput(snesInput, slots)?.key).toBe(snes.key);
    expect(getProfileSlotForInput(joybusInput, slots)?.key).toBe(joybus.key);
  });

  it('gives each MIDI Pro Guitar its own slot, and pro guitar inputs for new mappings', () => {
    const proGuitarProfile: proto.IProfile = {
      ...profile,
      opts: { ...profile.opts!, deviceSlotIdVersion: 2 },
      assignments: [
        { assignments: [{ midiChannel: 4 }] },
        { assignments: [{ midiProGuitar: proto.SubType.ProGuitarSquier }] },
        { assignments: [{ midiProGuitar: proto.SubType.ProGuitarMustang }] },
      ],
    };
    const slots = getProfileSlots(proGuitarProfile);
    // Numbered by subtype, so the guitars come before the untyped MIDI channel
    expect(slots.map((slot) => [slot.deviceKind, slot.slotId])).toEqual([
      ['midi', 3],
      ['midi', 2],
      ['midi', 1],
    ]);
    expect(createSlotInput(slots[1], { axis: false, button: true })).toEqual({
      midi: {
        deviceid: 2,
        sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
        midiProGuitarButton: { button: proto.ProGuitarMidiButtonType.ProGuitarMidi_A },
      },
    });
  });

  it('includes the assigned USB subtype in its slot label', () => {
    const item = { usbType: proto.SubType.GuitarHeroGuitar };

    expect(getProfileSlotLabel(item, 2)).toContain('GuitarHeroGuitar');
    expect(
      getProfileSlotLabel(item, 2, (key) =>
        key === 'assignments.slot'
          ? 'Slot'
          : key === 'assignments.source.usbTypeWithSubtype'
            ? 'USB Host'
            : key === 'subType.GuitarHeroGuitar'
              ? 'Guitar Hero Guitar'
              : key
      )
    ).toBe('Slot 2: USB Host (Guitar Hero Guitar)');
  });

  it('starts each source kind at one and coalesces matching slots across alternatives', () => {
    const typedProfile: proto.IProfile = {
      ...profile,
      assignments: [
        {
          assignments: [{ consoleType: { consoleType: null } }, { usbType: proto.SubType.Gamepad }],
        },
        {
          assignments: [
            { consoleType: { consoleType: null } },
            { usbDevice: { vid: 1, pid: 2 } },
            { ps2Cnt: proto.PS2ControllerType.PS2ControllerTypeGuitar },
          ],
        },
      ],
    };
    const slots = getProfileSlots(typedProfile);

    expect(slots.map((slot) => slot.key)).toEqual(['usbHost:1', 'psx:1']);
    expect(
      getProfileSlotForInput(
        {
          usbButton: {
            deviceid: 1,
            button: { gamepadButton: proto.GamepadButtonType.Gamepad_A },
          },
        },
        slots
      )?.deviceKind
    ).toBe('usbHost');
    expect(
      getProfileSlotForInput(
        {
          ps2Button: {
            deviceid: 1,
            button: proto.PS2ButtonType.PS2ButtonCross,
          },
        },
        slots
      )?.deviceKind
    ).toBe('psx');
  });

  it('resolves MIDI inputs to the explicitly selected typed slot', () => {
    const typedProfile: proto.IProfile = {
      ...profile,
      assignments: [
        { assignments: [{ midiChannel: 4 }] },
        { assignments: [{ usbType: proto.SubType.Gamepad }] },
      ],
    };
    const slots = getProfileSlots(typedProfile);

    expect(slots.map((slot) => slot.key)).toEqual(['midi:1', 'usbHost:1']);
    expect(
      getProfileSlotForInput(
        {
          midi: {
            deviceid: 1,
            sourceType: proto.MidiInputSourceType.MidiInputSourceType_USB,
          },
        },
        slots
      )?.deviceKind
    ).toBe('usbHost');
    expect(
      getProfileSlotForInput(
        {
          midi: {
            deviceid: 1,
            sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
          },
        },
        slots
      )?.deviceKind
    ).toBe('midi');
  });

  it('keeps legacy profiles on firmware trigger indices', () => {
    const assignments = [{}, { input: { input: {} } }, { usbType: proto.SubType.Gamepad }];
    expect(getAssignmentTriggerIds(assignments)).toEqual([0, 0, 0]);
    const legacyProfile = {
      ...profile,
      opts: { ...profile.opts, deviceSlotIdVersion: undefined },
      assignments: [{ assignments }],
    };
    expect(getProfileSlots(legacyProfile)[0].slotId).toBe(0);
  });

  it('counts slots by source kind within each alternative list', () => {
    const assignments = [
      { consoleType: { consoleType: null } },
      { usbType: proto.SubType.Gamepad },
      { ps2Cnt: proto.PS2ControllerType.PS2ControllerTypeGuitar },
      { usbDevice: { vid: 1, pid: 2 } },
    ];

    expect(getAssignmentSlotIds(assignments)).toEqual([0, 1, 1, 2]);
    expect(getAssignmentSlotIds(assignments.slice(0, 3))).toEqual([0, 1, 1]);
  });

  it('updates existing MIDI input channels from the slot without changing other inputs', () => {
    const channels = new Map([[getProfileSlotKey('midi', 1), 7]]);
    const input: proto.IInput = {
      shortcut: {
        inputs: [
          {
            midi: {
              deviceid: 1,
              sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
              midiNote: { note: 60, channel: 4 },
            },
          },
          {
            midi: {
              deviceid: 1,
              sourceType: proto.MidiInputSourceType.MidiInputSourceType_USB,
              midiNote: { note: 61, channel: 4 },
            },
          },
          {
            midi: {
              deviceid: 1,
              sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
              midiControlChange: { cc: 2, channel: 4 },
            },
          },
          {
            midi: {
              deviceid: 1,
              sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
              midiPitchBend: { channel: 4 },
            },
          },
          { gpio: { pin: 2, pinMode: proto.PinMode.PullUp, analog: false } },
        ],
      },
    };
    expect(withSlotMidiChannel(input, channels, getProfileSlots(profile)).shortcut?.inputs).toEqual(
      [
        {
          midi: {
            deviceid: 1,
            sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
            midiNote: { note: 60, channel: 7 },
          },
        },
        {
          midi: {
            deviceid: 1,
            sourceType: proto.MidiInputSourceType.MidiInputSourceType_USB,
            midiNote: { note: 61, channel: 4 },
          },
        },
        {
          midi: {
            deviceid: 1,
            sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
            midiControlChange: { cc: 2, channel: 7 },
          },
        },
        {
          midi: {
            deviceid: 1,
            sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
            midiPitchBend: { channel: 7 },
          },
        },
        { gpio: { pin: 2, pinMode: proto.PinMode.PullUp, analog: false } },
      ]
    );
    expect(input.shortcut?.inputs?.[0].midi?.midiNote?.channel).toBe(4);
  });

  it('does not apply a MIDI channel when a legacy input has an ambiguous typed slot', () => {
    const profileWithCollidingSlots: proto.IProfile = {
      ...profile,
      assignments: [
        { assignments: [{ midiChannel: 4 }] },
        { assignments: [{ usbType: proto.SubType.Gamepad }] },
      ],
    };
    const input: proto.IInput = {
      midi: { deviceid: 0, midiNote: { note: 60, channel: 4 } },
    };
    const channels = new Map([[getProfileSlotKey('midi', 0), 7]]);

    expect(withSlotMidiChannel(input, channels, getProfileSlots(profileWithCollidingSlots))).toBe(
      input
    );
  });
});

describe('cycle direct inputs', () => {
  // Issue 441: a Virtual Selector Switch position picked by its own combination
  const input: proto.IInput = {
    cycle: {
      deviceid: 1,
      inputDirect: [
        {},
        { shortcut: { inputs: [{ matrix: { deviceid: 4, pin: 2, outputPin: 3 } }] } },
      ],
    },
  };

  it('counts the devices a direct input reads as used', () => {
    expect(inputUsesDevice(input, 4)).toBe(true);
    expect(inputUsesDevice(input, 5)).toBe(false);
  });
});
