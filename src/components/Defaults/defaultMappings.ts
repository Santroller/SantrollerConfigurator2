import { proto } from '@/components/SettingsContext/config';
import {
  convertWheelOutput,
  isGuitarStringAxis,
} from '@/components/SettingsContext/subTypeMappings';

export interface DeviceStatusLike {
  id?: string;
  type?: string;
  wiiExtType?: proto.WiiExtType;
  ps2CntType?: proto.PS2ControllerType;
  snesCntType?: proto.SNESControllerType;
  joybusCntType?: proto.JoybusControllerType;
  device?: proto.IDevice;
}

// Helper builders for consistent mapping objects
function gpioButton(output: proto.IOutput): proto.IMapping {
  return {
    mapping: output,
    input: {
      gpio: {
        pin: -1,
        pinMode: proto.PinMode.PullUp,
        analog: false,
      },
    },
  };
}

function gpioAxis(output: proto.IOutput, center = 0, debounce?: number): proto.IMapping {
  return {
    mapping: output,
    input: {
      gpio: {
        pin: -1,
        pinMode: proto.PinMode.PullUp,
        analog: true,
      },
    },
    min: 0,
    max: 65535,
    center,
    debounce,
  };
}

function wiiButton(
  button: proto.WiiButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return {
    mapping: output,
    input: {
      wiiButton: {
        button,
        deviceid,
      },
    },
  };
}

function wiiAxis(
  axis: proto.WiiAxisType,
  deviceid: number,
  output: proto.IOutput,
  center = 0
): proto.IMapping {
  return {
    mapping: output,
    input: {
      wiiAxis: {
        axis,
        deviceid,
      },
    },
    min: 0,
    max: 65535,
    center,
  };
}

// The raw range each Wii tablet's pen covers, from the left, the top and the lightest touch, matching the
// firmware's drawing_tablet.hpp
const WII_UDRAW = {
  x: { axis: proto.WiiAxisType.WiiAxisUDrawPenX, min: 0x56, max: 0x7a5 },
  // the uDraw counts up from the bottom
  y: { axis: proto.WiiAxisType.WiiAxisUDrawPenY, min: 0x5a5, max: 0x5e },
  pressure: { axis: proto.WiiAxisType.WiiAxisUDrawPenPressure, min: 0x10, max: 505 },
  detected: proto.WiiButtonType.WiiButtonUDrawPenDetected,
};
const WII_DRAWSOME = {
  x: { axis: proto.WiiAxisType.WiiAxisDrawsomePenX, min: 0, max: 0x27ff },
  y: { axis: proto.WiiAxisType.WiiAxisDrawsomePenY, min: 0, max: 0x15ff },
  pressure: { axis: proto.WiiAxisType.WiiAxisDrawsomePenPressure, min: 0x10, max: 0x7ff },
  detected: proto.WiiButtonType.WiiButtonDrawsomePenDetected,
};

// They only differ in which tablet a Wii sees
const isTablet = (subType: proto.SubType) =>
  subType === proto.SubType.DrawingTablet || subType === proto.SubType.DrawsomeTablet;

function getWiiTabletDefaults(
  subType: proto.SubType,
  deviceid: number,
  uDraw: boolean
): proto.IMapping[] {
  const tablet = uDraw ? WII_UDRAW : WII_DRAWSOME;
  const pen = isTablet(subType);
  const pressure: proto.IMapping = {
    ...wiiAxis(
      tablet.pressure.axis,
      deviceid,
      pen
        ? { tabletAxis: proto.TabletAxisType.Tablet_PenPressure }
        : { gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger }
    ),
    min: tablet.pressure.min,
    max: tablet.pressure.max,
  };
  if (pen) {
    return [
      {
        ...wiiAxis(tablet.x.axis, deviceid, { tabletAxis: proto.TabletAxisType.Tablet_PenX }),
        min: tablet.x.min,
        max: tablet.x.max,
      },
      {
        ...wiiAxis(tablet.y.axis, deviceid, { tabletAxis: proto.TabletAxisType.Tablet_PenY }),
        min: tablet.y.min,
        max: tablet.y.max,
      },
      pressure,
      wiiButton(tablet.detected, deviceid, {
        tabletButton: proto.TabletButtonType.Tablet_PenDetected,
      }),
      ...(uDraw
        ? [
            wiiButton(proto.WiiButtonType.WiiButtonUDrawPenButton1, deviceid, {
              tabletButton: proto.TabletButtonType.Tablet_PenButton1,
            }),
            wiiButton(proto.WiiButtonType.WiiButtonUDrawPenButton2, deviceid, {
              tabletButton: proto.TabletButtonType.Tablet_PenButton2,
            }),
          ]
        : []),
    ];
  }
  // The stick follows the pen, and goes back to the centre when it's lifted
  const stick = (
    { axis, min, max }: { axis: proto.WiiAxisType; min: number; max: number },
    gamepadAxis: proto.GamepadAxisType
  ): proto.IMapping => {
    const mapping = wiiAxis(axis, deviceid, { gamepadAxis });
    return {
      ...mapping,
      input: {
        shifted: {
          input: mapping.input,
          shift: { wiiButton: { button: tablet.detected, deviceid } },
          invertShift: false,
        },
      },
      min,
      max,
      center: Math.round((min + max) / 2),
    };
  };
  return [
    stick(tablet.x, proto.GamepadAxisType.Gamepad_LeftStickX),
    // sticks have up at the max
    stick(
      { ...tablet.y, min: tablet.y.max, max: tablet.y.min },
      proto.GamepadAxisType.Gamepad_LeftStickY
    ),
    pressure,
    ...(uDraw
      ? [
          wiiButton(proto.WiiButtonType.WiiButtonUDrawPenClick, deviceid, {
            gamepadButton: proto.GamepadButtonType.Gamepad_A,
          }),
          wiiButton(proto.WiiButtonType.WiiButtonUDrawPenButton1, deviceid, {
            gamepadButton: proto.GamepadButtonType.Gamepad_B,
          }),
          wiiButton(proto.WiiButtonType.WiiButtonUDrawPenButton2, deviceid, {
            gamepadButton: proto.GamepadButtonType.Gamepad_X,
          }),
        ]
      : []),
  ];
}

function wiiStickToDpad(
  axis: proto.WiiAxisType,
  deviceid: number,
  high: boolean,
  button: proto.GamepadButtonType
): proto.IMapping {
  return {
    mapping: { gamepadButton: button },
    input: {
      wiiAxis: {
        axis,
        deviceid,
      },
    },
    trigger: high
      ? proto.AnalogToDigitalTriggerType.JoyHigh
      : proto.AnalogToDigitalTriggerType.JoyLow,
    // halfway between centre and the end of the stick's travel
    triggerValue: high ? 49152 : 16384,
  };
}

// A Wii button driving an axis: held is a full press, released is the axis rest
function wiiButtonAxis(
  button: proto.WiiButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return {
    ...wiiButton(button, deviceid, output),
    pressed: 65535,
    center: 0,
  };
}

// Guitar Hero kits stream MIDI for every hit, so pads read their notes (with velocity) from the
// Wii device instead of the digital buttons
// The notes a Guitar Hero World Tour kit plays for its pads, on channel 10, both from its own MIDI and over a
// Wii extension (https://wiibrew.org/wiki/Wiimote/Extension_Controllers/Guitar_Hero_World_Tour_(Wii)_Drums).
// Its hi-hat pedal is note 100, which GhHiHatFilter deals with.
export const GH_DRUM_NOTES = {
  red: 38,
  yellow: 46,
  blue: 48,
  orange: 49,
  green: 45,
  kick: 36,
};

function wiiDrumNote(note: number, deviceid: number, output: proto.IOutput): proto.IMapping {
  return midiNoteAxis(
    note,
    deviceid,
    output,
    10,
    proto.MidiInputSourceType.MidiInputSourceType_Wii
  );
}

function wiiTriggerButton(
  button: proto.WiiButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return {
    ...wiiButton(button, deviceid, output),
    min: 0,
    max: 65535,
  };
}

function ps2Button(
  button: proto.PS2ButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return {
    mapping: output,
    input: {
      ps2Button: {
        button,
        deviceid,
      },
    },
  };
}
// A digital button driving an axis (eg a tilt switch) has no range to calibrate, so it sends a
// fixed value while pressed
function ps2ButtonAxis(
  button: proto.PS2ButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return {
    ...ps2Button(button, deviceid, output),
    pressed: 65535,
    center: 0,
  };
}
function ps2TriggerButton(
  button: proto.PS2ButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return {
    mapping: output,
    input: {
      ps2Button: {
        button,
        deviceid,
      },
    },
    min: 0,
    max: 65535,
  };
}

function ps2Axis(
  axis: proto.PS2AxisType,
  deviceid: number,
  output: proto.IOutput,
  center = 0
): proto.IMapping {
  return {
    mapping: output,
    input: {
      ps2Axis: {
        axis,
        deviceid,
      },
    },
    min: 0,
    max: 65535,
    center,
  };
}

function crkdNeckButton(
  button: proto.CrkdNeckButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return {
    mapping: output,
    input: {
      crkd: {
        button,
        deviceid,
      },
    },
  };
}

function crkdDrumAxis(
  axis: proto.CrkdDrumAxisType,
  deviceid: number,
  output: proto.IOutput,
  center = 0
): proto.IMapping {
  return {
    mapping: output,
    input: {
      crkdDrum: {
        axis,
        deviceid,
      },
    },
    min: 0,
    max: 65535,
    center,
  };
}

function gh5NeckButton(
  button: proto.Gh5NeckButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return {
    mapping: output,
    input: {
      gh5Neck: {
        button,
        deviceid,
      },
    },
  };
}

function midiNoteAxis(
  note: number,
  deviceid: number,
  output: proto.IOutput,
  channel = 10,
  sourceType = proto.MidiInputSourceType.MidiInputSourceType_MIDI
): proto.IMapping {
  return {
    mapping: output,
    input: {
      midi: {
        deviceid,
        sourceType,
        midiNote: {
          note,
          channel,
        },
      },
    },
    min: 0,
    max: 65535,
    center: 0,
    // a MIDI hit is a single event, so hold it (at its peak velocity) long enough for a game to see it
    debounce: 30,
    peakBased: true,
  };
}

// Everything a MIDI device sends, passed on as it is, for a MIDI profile reading a MIDI instrument. Notes and
// controls mapped on their own later are left out of it, so those can be remapped.
export function midiPassthroughMapping(
  deviceid: number,
  sourceType = proto.MidiInputSourceType.MidiInputSourceType_MIDI
): proto.IMapping {
  return {
    mapping: { midiPassthrough: true },
    input: { midi: { deviceid, sourceType, midiPassthrough: {} } },
  };
}

function midiNoteButton(
  note: number,
  deviceid: number,
  output: proto.IOutput,
  channel = 10
): proto.IMapping {
  return {
    mapping: output,
    input: {
      midi: {
        deviceid,
        sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
        midiNote: {
          note,
          channel,
        },
      },
    },
    debounce: 30,
  };
}

// A control change as a button, held past 40 like the MIDI Pro Adapter reads its overdrive controls
function midiCcButton(
  cc: number,
  deviceid: number,
  output: proto.IOutput,
  channel = 1
): proto.IMapping {
  return {
    mapping: output,
    input: {
      midi: {
        deviceid,
        sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
        midiControlChange: { cc, channel },
      },
      digitalTrigger: proto.AnalogToDigitalTriggerType.JoyHigh,
      // control change values are scaled up by 9 bits
      digitalTriggerValue: 40 << 9,
    },
  };
}

function midiPitchBendAxis(deviceid: number, output: proto.IOutput, channel = 1): proto.IMapping {
  return {
    mapping: output,
    input: {
      midi: {
        deviceid,
        sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
        midiPitchBend: {
          channel,
        },
      },
    },
    min: 0,
    max: 65535,
    center: 32767,
  };
}

function protarNeckButton(
  button: proto.ProGuitarNeckButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return {
    mapping: output,
    input: {
      protarNeckButton: {
        button,
        deviceid,
      },
    },
  };
}

function protarNeckAxis(
  axis: proto.ProGuitarNeckAxisType,
  deviceid: number,
  output: proto.IOutput,
  center = 0
): proto.IMapping {
  return {
    mapping: output,
    input: {
      protarNeckAxis: {
        axis,
        deviceid,
      },
    },
    min: 0,
    max: 65535,
    center,
  };
}

function midiProGuitarButton(
  button: proto.ProGuitarMidiButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return {
    mapping: output,
    input: {
      midi: {
        deviceid,
        sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
        midiProGuitarButton: {
          button,
        },
      },
    },
  };
}

function midiProGuitarAxis(
  axis: proto.ProGuitarAxisType,
  deviceid: number,
  output: proto.IOutput,
  center = 0
): proto.IMapping {
  return {
    mapping: output,
    input: {
      midi: {
        deviceid,
        sourceType: proto.MidiInputSourceType.MidiInputSourceType_MIDI,
        midiProGuitarAxis: {
          axis,
        },
      },
    },
    min: 0,
    max: 65535,
    center,
  };
}

const GUITAR_STRING_AXES = Object.values(proto.ProGuitarAxisType).filter(
  (v): v is proto.ProGuitarAxisType => typeof v === 'number' && isGuitarStringAxis(v)
);

// These pass a real portal's messages on, and only to a game for that same portal
export const isToyPortal = (subType: proto.SubType) =>
  subType === proto.SubType.Skylanders ||
  subType === proto.SubType.DisneyInfinity ||
  subType === proto.SubType.LegoDimensions;

// ---------------------------------------------------------------------------
// 1. GPIO Defaults (Hardware-agnostic templates for all SubTypes)
// ---------------------------------------------------------------------------
export function getGpioDefaults(subType: proto.SubType): proto.IMapping[] {
  switch (subType) {
    // A portal's messages are passed straight through, it has nothing to map
    case proto.SubType.Skylanders:
    case proto.SubType.DisneyInfinity:
    case proto.SubType.LegoDimensions:
      return [];

    case proto.SubType.GuitarHeroGuitar:
      return [
        gpioAxis({ ghAxis: proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Whammy }, 0),
        gpioAxis({ ghAxis: proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Tilt }, 32768),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Green }),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Red }),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Yellow }),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Blue }),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Orange }),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapGreen }),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapRed }),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapYellow }),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapBlue }),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapOrange }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
        gpioButton({ ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Pedal }),
      ];

    case proto.SubType.RockBandGuitar:
    case proto.SubType.PowerGigGuitar:
      return [
        gpioAxis({ rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Whammy }, 0),
        gpioAxis({ rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Tilt }, 32768),
        gpioAxis({ rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Pickup }, 0),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Green }),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Red }),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Yellow }),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Blue }),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Orange }),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloGreen }),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloRed }),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloYellow }),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloBlue }),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloOrange }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
        gpioButton({ rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Pedal }),
        ...(subType === proto.SubType.PowerGigGuitar
          ? GUITAR_STRING_AXES.map((proAxis) => gpioAxis({ proAxis }, 0))
          : []),
      ];

    case proto.SubType.GuitarHeroDrums:
      return [
        gpioAxis({ ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_RedPad }, 0, 30),
        gpioAxis({ ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_YellowPad }, 0, 30),
        gpioAxis({ ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_BluePad }, 0, 30),
        gpioAxis({ ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_OrangePad }, 0, 30),
        gpioAxis({ ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_GreenPad }, 0, 30),
        gpioAxis({ ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_KickPedal }, 0, 0),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_A }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_B }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_X }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Y }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
      ];

    case proto.SubType.RockBandDrums:
    case proto.SubType.PowerGigDrum:
      return [
        gpioAxis({ rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_RedPad }, 0, 30),
        gpioAxis({ rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_YellowPad }, 0, 30),
        gpioAxis({ rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_BluePad }, 0, 30),
        gpioAxis({ rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_GreenPad }, 0, 30),
        // Power Gig's kit has no cymbals
        ...(subType === proto.SubType.PowerGigDrum
          ? []
          : [
              gpioAxis(
                { rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_YellowCymbal },
                0,
                30
              ),
              gpioAxis({ rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_BlueCymbal }, 0, 30),
              gpioAxis(
                { rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_GreenCymbal },
                0,
                30
              ),
            ]),
        gpioButton({ rbDrumButton: proto.RockBandDrumsButtonType.RockBandDrums_Kick1Pedal }),
        gpioButton({ rbDrumButton: proto.RockBandDrumsButtonType.RockBandDrums_Kick2Pedal }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_A }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_B }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_X }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Y }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
      ];

    case proto.SubType.LiveGuitar:
      return [
        gpioAxis({ ghlAxis: proto.GuitarHeroLiveGuitarAxisType.GuitarHeroLiveGuitar_Whammy }, 0),
        gpioAxis({ ghlAxis: proto.GuitarHeroLiveGuitarAxisType.GuitarHeroLiveGuitar_Tilt }, 32768),
        gpioButton({ ghlButton: proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_White1 }),
        gpioButton({ ghlButton: proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_White2 }),
        gpioButton({ ghlButton: proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_White3 }),
        gpioButton({ ghlButton: proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_Black1 }),
        gpioButton({ ghlButton: proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_Black2 }),
        gpioButton({ ghlButton: proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_Black3 }),
        gpioButton({
          ghlButton: proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_StrumUp,
        }),
        gpioButton({
          ghlButton: proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_StrumDown,
        }),
        gpioButton({ ghlButton: proto.GuitarHeroLiveGuitarButtonType.GuitarHeroLiveGuitar_GHTV }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
      ];

    case proto.SubType.DjHeroTurntable:
      return [
        gpioAxis({ djhAxis: proto.DJHTurntableAxisType.DJHTurntable_LeftVelocity }, 32767),
        gpioAxis({ djhAxis: proto.DJHTurntableAxisType.DJHTurntable_RightVelocity }, 32767),
        gpioAxis({ djhAxis: proto.DJHTurntableAxisType.DJHTurntable_Crossfader }, 32767),
        gpioAxis({ djhAxis: proto.DJHTurntableAxisType.DJHTurntable_EffectsKnob }, 32767),
        gpioButton({ djhButton: proto.DJHTurntableButtonType.DJHTurntable_LeftGreen }),
        gpioButton({ djhButton: proto.DJHTurntableButtonType.DJHTurntable_LeftRed }),
        gpioButton({ djhButton: proto.DJHTurntableButtonType.DJHTurntable_LeftBlue }),
        gpioButton({ djhButton: proto.DJHTurntableButtonType.DJHTurntable_RightGreen }),
        gpioButton({ djhButton: proto.DJHTurntableButtonType.DJHTurntable_RightRed }),
        gpioButton({ djhButton: proto.DJHTurntableButtonType.DJHTurntable_RightBlue }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_A }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_B }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_X }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Y }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
      ];

    case proto.SubType.Taiko:
      return [
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_A }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
      ];

    // Konami pads have face buttons in the corners: cross / circle at the top, triangle / square
    // at the bottom
    case proto.SubType.Dancepad:
      return [
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_A }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_B }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Y }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_X }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
      ];

    case proto.SubType.ProKeys:
      return [
        gpioButton({ proKeyMultiple: 25 }),
        gpioButton({ proKeyboardButton: proto.ProKeyboardButtonType.ProKeyboardOverdrive }),
        gpioAxis({ proKeyboardAxis: proto.ProKeyboardAxisType.ProKeyboardPedal }, 0),
        gpioAxis({ proKeyboardAxis: proto.ProKeyboardAxisType.ProKeyboardTouchPad }, 32767),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_A }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_B }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_X }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Y }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
      ];

    case proto.SubType.KeyboardMania:
      return Object.values(proto.KeyboardManiaButtonType)
        .filter((v): v is proto.KeyboardManiaButtonType => typeof v === 'number')
        .map((kbmButton) => gpioButton({ kbmButton }));

    case proto.SubType.ProGuitarMustang:
    case proto.SubType.ProGuitarSquier:
      return [
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_LowEFret }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_AFret }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_DFret }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_GFret }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_BFret }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_HighEFret }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_LowEFretVelocity }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_AFretVelocity }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_DFretVelocity }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_GFretVelocity }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_BFretVelocity }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_HighEFretVelocity }, 0),
        gpioAxis({ proAxis: proto.ProGuitarAxisType.ProGuitar_Tilt }, 32768),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_Green }),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_Red }),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_Yellow }),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_Blue }),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_Orange }),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_SoloGreen }),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_SoloRed }),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_SoloYellow }),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_SoloBlue }),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_SoloOrange }),
        gpioButton({ proButton: proto.ProGuitarButtonType.ProGuitar_Pedal }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_A }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_B }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_X }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Y }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
      ];

    // No pen detect, as the pen counts as always being there without one
    case proto.SubType.DrawingTablet:
    case proto.SubType.DrawsomeTablet:
      return [
        gpioAxis({ tabletAxis: proto.TabletAxisType.Tablet_PenX }, 0),
        gpioAxis({ tabletAxis: proto.TabletAxisType.Tablet_PenY }, 0),
        gpioAxis({ tabletAxis: proto.TabletAxisType.Tablet_PenPressure }, 0),
        gpioButton({ tabletButton: proto.TabletButtonType.Tablet_PenButton1 }),
        gpioButton({ tabletButton: proto.TabletButtonType.Tablet_PenButton2 }),
      ];

    // Microsoft's wheel layout: the paddles are the shoulder buttons
    case proto.SubType.Wheel:
      return [
        gpioAxis({ wheelAxis: proto.WheelAxisType.Wheel_Steering }, 32767),
        gpioAxis({ wheelAxis: proto.WheelAxisType.Wheel_Accelerator }, 0),
        gpioAxis({ wheelAxis: proto.WheelAxisType.Wheel_Brake }, 0),
        gpioAxis({ wheelAxis: proto.WheelAxisType.Wheel_Clutch }, 0),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_A }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_B }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_X }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Y }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
        // only PS4 and PS5 wheels (G29s) send these
        ...Object.values(proto.WheelButtonType)
          .filter((v): v is proto.WheelButtonType => typeof v === 'number')
          .map((wheelButton) => gpioButton({ wheelButton })),
      ];

    case proto.SubType.Gamepad:
    default:
      return [
        gpioAxis({ gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX }, 32767),
        gpioAxis({ gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY }, 32767),
        gpioAxis({ gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickX }, 32767),
        gpioAxis({ gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickY }, 32767),
        gpioAxis({ gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger }, 0),
        gpioAxis({ gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger }, 0),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_A }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_B }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_X }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Y }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_LeftThumbClick }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_RightThumbClick }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Back }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Start }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Guide }),
        gpioButton({ gamepadButton: proto.GamepadButtonType.Gamepad_Capture }),
      ];
  }
}

// ---------------------------------------------------------------------------
// 2. Wii Extension Defaults
// ---------------------------------------------------------------------------
export function getWiiDefaults(
  subType: proto.SubType,
  deviceId: number,
  deviceStatus?: DeviceStatusLike
): proto.IMapping[] {
  const ext = deviceStatus?.wiiExtType;

  const isGuitarExt = ext === proto.WiiExtType.WiiGuitarHeroGuitar;
  const isDrumExt = ext === proto.WiiExtType.WiiGuitarHeroDrums;
  const isTaikoExt = ext === proto.WiiExtType.WiiTaikoNoTatsujinController;
  const isDjExt = ext === proto.WiiExtType.WiiDjHeroTurntable;
  const isNunchuk = ext === proto.WiiExtType.WiiNunchuk;
  const isUDraw = ext === proto.WiiExtType.WiiThqUdrawTablet;
  const isDrawsome = ext === proto.WiiExtType.WiiUbisoftDrawsomeTablet;
  const isClassicExt =
    ext === proto.WiiExtType.WiiClassicController ||
    ext === proto.WiiExtType.WiiClassicControllerPro;
  const isClassicProExt = ext === proto.WiiExtType.WiiClassicControllerPro;

  if (subType === proto.SubType.Dancepad && isClassicExt) {
    return [
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicA, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicB, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_B,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicY, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Y,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicX, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_X,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicMinus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicPlus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  // 1. Guitar Extension (or Guitar SubTypes if not specifically detected otherwise)
  if (
    isGuitarExt ||
    (!isDrumExt &&
      !isTaikoExt &&
      !isDjExt &&
      !isClassicExt &&
      !isNunchuk &&
      !isUDraw &&
      !isDrawsome &&
      (subType === proto.SubType.GuitarHeroGuitar || subType === proto.SubType.RockBandGuitar))
  ) {
    if (subType === proto.SubType.RockBandGuitar) {
      return [
        wiiAxis(
          proto.WiiAxisType.WiiAxisGuitarWhammy,
          deviceId,
          { rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Whammy },
          0
        ),
        wiiAxis(
          proto.WiiAxisType.WiiAxisGuitarJoystickX,
          deviceId,
          { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
          32767
        ),
        wiiAxis(
          proto.WiiAxisType.WiiAxisGuitarJoystickY,
          deviceId,
          { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
          32767
        ),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarGreen, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Green,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarRed, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Red,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarYellow, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Yellow,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarBlue, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Blue,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarOrange, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Orange,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarTapGreen, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloGreen,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarTapRed, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloRed,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarTapYellow, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloYellow,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarTapBlue, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloBlue,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarTapOrange, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloOrange,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarStrumUp, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarStrumDown, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarMinus, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Back,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarPlus, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Start,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonGuitarPedal, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Pedal,
        }),
      ];
    }
    return [
      wiiAxis(
        proto.WiiAxisType.WiiAxisGuitarWhammy,
        deviceId,
        { ghAxis: proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Whammy },
        0
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisGuitarJoystickX,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisGuitarJoystickY,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
        32767
      ),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarGreen, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Green,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarRed, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Red,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarYellow, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Yellow,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarBlue, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Blue,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarOrange, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Orange,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarTapGreen, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapGreen,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarTapRed, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapRed,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarTapYellow, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapYellow,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarTapBlue, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapBlue,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarTapOrange, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapOrange,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarStrumUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarStrumDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarMinus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarPlus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonGuitarPedal, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Pedal,
      }),
    ];
  }

  // 2. Drum Extension (or Drum SubTypes)
  if (
    isDrumExt ||
    subType === proto.SubType.GuitarHeroDrums ||
    subType === proto.SubType.RockBandDrums
  ) {
    if (subType === proto.SubType.RockBandDrums) {
      return [
        wiiAxis(
          proto.WiiAxisType.WiiAxisDrumJoystickX,
          deviceId,
          { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
          32767
        ),
        wiiAxis(
          proto.WiiAxisType.WiiAxisDrumJoystickY,
          deviceId,
          { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
          32767
        ),
        wiiDrumNote(GH_DRUM_NOTES.red, deviceId, {
          rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_RedPad,
        }),
        wiiDrumNote(GH_DRUM_NOTES.yellow, deviceId, {
          rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_YellowPad,
        }),
        wiiDrumNote(GH_DRUM_NOTES.blue, deviceId, {
          rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_BluePad,
        }),
        wiiDrumNote(GH_DRUM_NOTES.green, deviceId, {
          rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_GreenPad,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicLt, deviceId, {
          rbDrumButton: proto.RockBandDrumsButtonType.RockBandDrums_Kick1Pedal,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicRt, deviceId, {
          rbDrumButton: proto.RockBandDrumsButtonType.RockBandDrums_Kick2Pedal,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicDPadDown, deviceId, {
          rbDrumButton: proto.RockBandDrumsButtonType.RockBandDrums_Kick1Pedal,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicDPadUp, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicDPadLeft, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicDPadRight, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicZl, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicZr, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonDrumMinus, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Back,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonDrumPlus, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Start,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicMinus, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Back,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicPlus, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Start,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicHome, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Guide,
        }),
      ];
    }
    if (subType === proto.SubType.GuitarHeroDrums) {
      return [
        wiiAxis(
          proto.WiiAxisType.WiiAxisDrumJoystickX,
          deviceId,
          { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
          32767
        ),
        wiiAxis(
          proto.WiiAxisType.WiiAxisDrumJoystickY,
          deviceId,
          { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
          32767
        ),
        wiiDrumNote(GH_DRUM_NOTES.green, deviceId, {
          ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_GreenPad,
        }),
        wiiDrumNote(GH_DRUM_NOTES.red, deviceId, {
          ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_RedPad,
        }),
        wiiDrumNote(GH_DRUM_NOTES.yellow, deviceId, {
          ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_YellowPad,
        }),
        wiiDrumNote(GH_DRUM_NOTES.blue, deviceId, {
          ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_BluePad,
        }),
        wiiDrumNote(GH_DRUM_NOTES.orange, deviceId, {
          ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_OrangePad,
        }),
        wiiDrumNote(GH_DRUM_NOTES.kick, deviceId, {
          ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_KickPedal,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicDPadUp, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicDPadLeft, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicDPadRight, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicZl, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicZr, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonDrumMinus, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Back,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonDrumPlus, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Start,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicMinus, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Back,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicPlus, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Start,
        }),
        wiiButton(proto.WiiButtonType.WiiButtonClassicHome, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Guide,
        }),
      ];
    }
    return [
      wiiAxis(
        proto.WiiAxisType.WiiAxisDrumJoystickX,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisDrumJoystickY,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
        32767
      ),
      wiiButton(proto.WiiButtonType.WiiButtonClassicA, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicB, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_B,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicX, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_X,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicY, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Y,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicZl, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicZr, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
      }),
      wiiButtonAxis(proto.WiiButtonType.WiiButtonClassicLt, deviceId, {
        gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger,
      }),
      wiiButtonAxis(proto.WiiButtonType.WiiButtonClassicRt, deviceId, {
        gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonDrumMinus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonDrumPlus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicMinus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicPlus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicHome, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Guide,
      }),
    ];
  }

  // 3. Taiko Extension (or Taiko SubType)
  if (isTaikoExt || subType === proto.SubType.Taiko) {
    return [
      wiiButton(proto.WiiButtonType.WiiButtonTaTaConLeftDrumRim, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonTaTaConLeftDrumCenter, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonTaTaConRightDrumCenter, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonTaTaConRightDrumRim, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicMinus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicPlus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  // 4. DJ Hero Extension (or DJ Hero SubType)
  if (isDjExt || subType === proto.SubType.DjHeroTurntable) {
    return [
      wiiAxis(
        proto.WiiAxisType.WiiAxisDjTurntableLeft,
        deviceId,
        { djhAxis: proto.DJHTurntableAxisType.DJHTurntable_LeftVelocity },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisDjTurntableRight,
        deviceId,
        { djhAxis: proto.DJHTurntableAxisType.DJHTurntable_RightVelocity },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisDjCrossfadeSlider,
        deviceId,
        { djhAxis: proto.DJHTurntableAxisType.DJHTurntable_Crossfader },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisDjEffectDial,
        deviceId,
        { djhAxis: proto.DJHTurntableAxisType.DJHTurntable_EffectsKnob },
        32767
      ),
      // The stick goes to the d-pad: a turntable report has no stick fields, the table
      // velocities sit where the left stick would be
      wiiStickToDpad(
        proto.WiiAxisType.WiiAxisDjStickY,
        deviceId,
        true,
        proto.GamepadButtonType.Gamepad_DpadUp
      ),
      wiiStickToDpad(
        proto.WiiAxisType.WiiAxisDjStickY,
        deviceId,
        false,
        proto.GamepadButtonType.Gamepad_DpadDown
      ),
      wiiStickToDpad(
        proto.WiiAxisType.WiiAxisDjStickX,
        deviceId,
        false,
        proto.GamepadButtonType.Gamepad_DpadLeft
      ),
      wiiStickToDpad(
        proto.WiiAxisType.WiiAxisDjStickX,
        deviceId,
        true,
        proto.GamepadButtonType.Gamepad_DpadRight
      ),
      wiiButton(proto.WiiButtonType.WiiButtonDjHeroLeftGreen, deviceId, {
        djhButton: proto.DJHTurntableButtonType.DJHTurntable_LeftGreen,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonDjHeroLeftRed, deviceId, {
        djhButton: proto.DJHTurntableButtonType.DJHTurntable_LeftRed,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonDjHeroLeftBlue, deviceId, {
        djhButton: proto.DJHTurntableButtonType.DJHTurntable_LeftBlue,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonDjHeroRightGreen, deviceId, {
        djhButton: proto.DJHTurntableButtonType.DJHTurntable_RightGreen,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonDjHeroRightRed, deviceId, {
        djhButton: proto.DJHTurntableButtonType.DJHTurntable_RightRed,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonDjHeroRightBlue, deviceId, {
        djhButton: proto.DJHTurntableButtonType.DJHTurntable_RightBlue,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonDjHeroEuphoria, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Y,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonDjHeroMinus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonDjHeroPlus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  // 5. Nunchuk
  if (isNunchuk) {
    return [
      wiiAxis(
        proto.WiiAxisType.WiiAxisNunchukStickX,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisNunchukStickY,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
        32767
      ),
      wiiButton(proto.WiiButtonType.WiiButtonNunchukC, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
      }),
      wiiButtonAxis(proto.WiiButtonType.WiiButtonNunchukZ, deviceId, {
        gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger,
      }),
      wiiAxis(
        proto.WiiAxisType.WiiAxisNunchukAccelerationX,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickX },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisNunchukAccelerationY,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickY },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisNunchukAccelerationZ,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger },
        0
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisNunchukRotationPitch,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger },
        0
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisNunchukRotationRoll,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger },
        0
      ),
    ];
  }

  // 6. uDraw and Drawsome tablets
  if (isUDraw || isDrawsome) {
    return getWiiTabletDefaults(subType, deviceId, isUDraw);
  }

  if (isClassicProExt) {
    return [
      wiiAxis(
        proto.WiiAxisType.WiiAxisClassicLeftStickX,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisClassicLeftStickY,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisClassicRightStickX,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickX },
        32767
      ),
      wiiAxis(
        proto.WiiAxisType.WiiAxisClassicRightStickY,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickY },
        32767
      ),
      wiiButton(proto.WiiButtonType.WiiButtonClassicA, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicB, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_B,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicX, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_X,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicY, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Y,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicDPadRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicLt, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicRt, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
      }),
      wiiTriggerButton(proto.WiiButtonType.WiiButtonClassicZl, deviceId, {
        gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger,
      }),
      wiiTriggerButton(proto.WiiButtonType.WiiButtonClassicZr, deviceId, {
        gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicPlus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicMinus, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      wiiButton(proto.WiiButtonType.WiiButtonClassicHome, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Guide,
      }),
    ];
  }

  // 8. Default / Classic Controller (Full Gamepad)
  return [
    wiiAxis(
      proto.WiiAxisType.WiiAxisClassicLeftStickX,
      deviceId,
      { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
      32767
    ),
    wiiAxis(
      proto.WiiAxisType.WiiAxisClassicLeftStickY,
      deviceId,
      { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
      32767
    ),
    wiiAxis(
      proto.WiiAxisType.WiiAxisClassicRightStickX,
      deviceId,
      { gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickX },
      32767
    ),
    wiiAxis(
      proto.WiiAxisType.WiiAxisClassicRightStickY,
      deviceId,
      { gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickY },
      32767
    ),
    wiiButton(proto.WiiButtonType.WiiButtonClassicA, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_A,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicB, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_B,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicX, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_X,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicY, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_Y,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicDPadUp, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicDPadDown, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicDPadLeft, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicDPadRight, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicZl, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicZr, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
    }),
    wiiTriggerButton(proto.WiiButtonType.WiiButtonClassicLt, deviceId, {
      gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger,
    }),
    wiiTriggerButton(proto.WiiButtonType.WiiButtonClassicRt, deviceId, {
      gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicPlus, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_Start,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicMinus, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_Back,
    }),
    wiiButton(proto.WiiButtonType.WiiButtonClassicHome, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_Guide,
    }),
  ];
}

// ---------------------------------------------------------------------------
// 3. PS1/PS2 Port Defaults (`psx`)
// ---------------------------------------------------------------------------
export function getPs2Defaults(
  subType: proto.SubType,
  deviceId: number,
  deviceStatus?: DeviceStatusLike
): proto.IMapping[] {
  const cntType = deviceStatus?.ps2CntType;
  const isGuitar = cntType === proto.PS2ControllerType.PS2ControllerTypeGuitar;
  const isTaiko = cntType === proto.PS2ControllerType.PS2ControllerTypeTaiko;
  const isMouse = cntType === proto.PS2ControllerType.PS2ControllerTypeMouse;
  const isNegCon = cntType === proto.PS2ControllerType.PS2ControllerTypeNegCon;
  const isJogCon = cntType === proto.PS2ControllerType.PS2ControllerTypeJogCon;
  const isGunCon = cntType === proto.PS2ControllerType.PS2ControllerTypeGunCon;
  const isDigital = cntType === proto.PS2ControllerType.PS2ControllerTypeDigital;
  const isPopn = cntType === proto.PS2ControllerType.PS2ControllerTypePopNMusic;
  const isGuitarFreaks = cntType === proto.PS2ControllerType.PS2ControllerTypeGuitarFreaks;
  const isDrumMania = cntType === proto.PS2ControllerType.PS2ControllerTypeDrumMania;
  const isFishingRod = cntType === proto.PS2ControllerType.PS2ControllerTypeFishingRod;

  if (isDrumMania || subType === proto.SubType.DrumMania) {
    // DrumMania kits are plain digital pads, each pad sends a fixed button
    const P = proto.PS2ButtonType;
    const D = proto.DrumManiaButtonType;
    const inputs: [proto.PS2ButtonType, proto.DrumManiaButtonType][] = isDrumMania
      ? [
          [P.PS2ButtonDrumManiaHiHat, D.DrumMania_HiHat],
          [P.PS2ButtonDrumManiaSnare, D.DrumMania_Snare],
          [P.PS2ButtonDrumManiaHighTom, D.DrumMania_HighTom],
          [P.PS2ButtonDrumManiaLowTom, D.DrumMania_LowTom],
          [P.PS2ButtonDrumManiaCymbal, D.DrumMania_Cymbal],
          [P.PS2ButtonDrumManiaBassPedal, D.DrumMania_BassPedal],
        ]
      : [
          [P.PS2ButtonTriangle, D.DrumMania_HiHat],
          [P.PS2ButtonCircle, D.DrumMania_Snare],
          [P.PS2ButtonR2, D.DrumMania_HighTom],
          [P.PS2ButtonR1, D.DrumMania_LowTom],
          [P.PS2ButtonCross, D.DrumMania_Cymbal],
          [P.PS2ButtonL2, D.DrumMania_BassPedal],
        ];
    const output = (button: proto.DrumManiaButtonType): proto.IOutput => {
      if (subType === proto.SubType.DrumMania) {
        return { dmButton: button };
      }
      switch (button) {
        case D.DrumMania_HiHat:
          return { gamepadButton: proto.GamepadButtonType.Gamepad_Y };
        case D.DrumMania_Snare:
          return { gamepadButton: proto.GamepadButtonType.Gamepad_B };
        case D.DrumMania_HighTom:
          return { gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger };
        case D.DrumMania_LowTom:
          return { gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder };
        case D.DrumMania_Cymbal:
          return { gamepadButton: proto.GamepadButtonType.Gamepad_A };
        default:
          return { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger };
      }
    };
    return [
      ...inputs.map(([input, button]) => {
        const mapping = output(button);
        return mapping.gamepadAxis != null
          ? ps2TriggerButton(input, deviceId, mapping)
          : ps2Button(input, deviceId, mapping);
      }),
      ps2Button(P.PS2ButtonSelect, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      ps2Button(P.PS2ButtonStart, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  if (isGuitarFreaks || subType === proto.SubType.GuitarFreaks) {
    // GuitarFreaks has one pick, so both strums go to it. The firmware queues the pick so a quick
    // re-strum still reaches the console as a separate pick.
    // Its red, green and blue frets sit where a guitar hero guitar's green, red and yellow are.
    const P = proto.PS2ButtonType;
    const F = proto.GuitarFreaksButtonType;
    const inputs: [proto.PS2ButtonType, proto.GuitarFreaksButtonType][] = isGuitarFreaks
      ? [
          [P.PS2ButtonGuitarFreaksRed, F.GuitarFreaks_Red],
          [P.PS2ButtonGuitarFreaksGreen, F.GuitarFreaks_Green],
          [P.PS2ButtonGuitarFreaksBlue, F.GuitarFreaks_Blue],
          [P.PS2ButtonGuitarFreaksPick, F.GuitarFreaks_Strum],
          [P.PS2ButtonGuitarFreaksTilt, F.GuitarFreaks_Tilt],
        ]
      : isGuitar
        ? [
            [P.PS2ButtonGuitarGreen, F.GuitarFreaks_Red],
            [P.PS2ButtonGuitarRed, F.GuitarFreaks_Green],
            [P.PS2ButtonGuitarYellow, F.GuitarFreaks_Blue],
            [P.PS2ButtonGuitarStrumUp, F.GuitarFreaks_Strum],
            [P.PS2ButtonGuitarStrumDown, F.GuitarFreaks_Strum],
            [P.PS2ButtonGuitarTilt, F.GuitarFreaks_Tilt],
          ]
        : [
            [P.PS2ButtonR2, F.GuitarFreaks_Red],
            [P.PS2ButtonCircle, F.GuitarFreaks_Green],
            [P.PS2ButtonTriangle, F.GuitarFreaks_Blue],
            [P.PS2ButtonDpadUp, F.GuitarFreaks_Strum],
            [P.PS2ButtonDpadDown, F.GuitarFreaks_Strum],
            [P.PS2ButtonL2, F.GuitarFreaks_Tilt],
          ];
    const output = (button: proto.GuitarFreaksButtonType): proto.IOutput => {
      if (subType === proto.SubType.GuitarFreaks) {
        return { gfButton: button };
      }
      const gh = subType === proto.SubType.GuitarHeroGuitar;
      const rb = subType === proto.SubType.RockBandGuitar;
      switch (button) {
        case F.GuitarFreaks_Red:
          return gh
            ? { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Green }
            : rb
              ? { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Green }
              : { gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger };
        case F.GuitarFreaks_Green:
          return gh
            ? { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Red }
            : rb
              ? { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Red }
              : { gamepadButton: proto.GamepadButtonType.Gamepad_B };
        case F.GuitarFreaks_Blue:
          return gh
            ? { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Yellow }
            : rb
              ? { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Yellow }
              : { gamepadButton: proto.GamepadButtonType.Gamepad_Y };
        case F.GuitarFreaks_Tilt:
          return gh
            ? { ghAxis: proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Tilt }
            : rb
              ? { rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Tilt }
              : { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger };
        default:
          return { gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp };
      }
    };
    return [
      ...inputs.map(([input, button]) => {
        const mapping = output(button);
        return mapping.gamepadAxis != null
          ? ps2TriggerButton(input, deviceId, mapping)
          : ps2Button(input, deviceId, mapping);
      }),
      ps2Button(isGuitar ? P.PS2ButtonGuitarSelect : P.PS2ButtonSelect, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      ps2Button(isGuitar ? P.PS2ButtonGuitarStart : P.PS2ButtonStart, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  if (subType === proto.SubType.BeatMania) {
    // beatmania IIDX controllers are plain digital pads, https://github.com/PCSX2/pcsx2/issues/10176
    const B = proto.BeatManiaButtonType;
    const buttons: [proto.PS2ButtonType, proto.BeatManiaButtonType][] = [
      [proto.PS2ButtonType.PS2ButtonSquare, B.BeatMania_Button1],
      [proto.PS2ButtonType.PS2ButtonL1, B.BeatMania_Button2],
      [proto.PS2ButtonType.PS2ButtonCross, B.BeatMania_Button3],
      [proto.PS2ButtonType.PS2ButtonR1, B.BeatMania_Button4],
      [proto.PS2ButtonType.PS2ButtonCircle, B.BeatMania_Button5],
      [proto.PS2ButtonType.PS2ButtonL2, B.BeatMania_Button6],
      [proto.PS2ButtonType.PS2ButtonDpadLeft, B.BeatMania_Button7],
      [proto.PS2ButtonType.PS2ButtonDpadUp, B.BeatMania_ScratchClockwise],
      [proto.PS2ButtonType.PS2ButtonDpadDown, B.BeatMania_ScratchCounterClockwise],
      [proto.PS2ButtonType.PS2ButtonR2, B.BeatMania_Pedal],
    ];
    return [
      ...buttons.map(([input, bmButton]) => ps2Button(input, deviceId, { bmButton })),
      ps2Button(proto.PS2ButtonType.PS2ButtonSelect, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonStart, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  if (isPopn || subType === proto.SubType.PopNMusic) {
    // Left to right, matching PCSX2's PadPopn. Pop'n pads hold dpad left, right and down, so those are never mapped.
    const G = proto.GamepadButtonType;
    const buttons: [proto.PS2ButtonType, proto.PS2ButtonType, proto.IOutput][] = [
      [
        proto.PS2ButtonType.PS2ButtonPopN1,
        proto.PS2ButtonType.PS2ButtonTriangle,
        { gamepadButton: G.Gamepad_Y },
      ],
      [
        proto.PS2ButtonType.PS2ButtonPopN2,
        proto.PS2ButtonType.PS2ButtonCircle,
        { gamepadButton: G.Gamepad_B },
      ],
      [
        proto.PS2ButtonType.PS2ButtonPopN3,
        proto.PS2ButtonType.PS2ButtonR1,
        { gamepadButton: G.Gamepad_RightShoulder },
      ],
      [
        proto.PS2ButtonType.PS2ButtonPopN4,
        proto.PS2ButtonType.PS2ButtonCross,
        { gamepadButton: G.Gamepad_A },
      ],
      [
        proto.PS2ButtonType.PS2ButtonPopN5,
        proto.PS2ButtonType.PS2ButtonL1,
        { gamepadButton: G.Gamepad_LeftShoulder },
      ],
      [
        proto.PS2ButtonType.PS2ButtonPopN6,
        proto.PS2ButtonType.PS2ButtonSquare,
        { gamepadButton: G.Gamepad_X },
      ],
      [
        proto.PS2ButtonType.PS2ButtonPopN7,
        proto.PS2ButtonType.PS2ButtonR2,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger },
      ],
      [
        proto.PS2ButtonType.PS2ButtonPopN8,
        proto.PS2ButtonType.PS2ButtonDpadUp,
        { gamepadButton: G.Gamepad_DpadUp },
      ],
      [
        proto.PS2ButtonType.PS2ButtonPopN9,
        proto.PS2ButtonType.PS2ButtonL2,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger },
      ],
    ];
    return [
      ...buttons.map(([popnInput, psInput, gamepadOutput], index) => {
        const input = isPopn ? popnInput : psInput;
        if (subType === proto.SubType.PopNMusic) {
          return ps2Button(input, deviceId, {
            popnButton: (proto.PopNMusicButtonType.PopNMusic_Button1 +
              index) as proto.PopNMusicButtonType,
          });
        }
        return gamepadOutput.gamepadAxis != null
          ? ps2TriggerButton(input, deviceId, gamepadOutput)
          : ps2Button(input, deviceId, gamepadOutput);
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonSelect, deviceId, {
        gamepadButton: G.Gamepad_Back,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonStart, deviceId, {
        gamepadButton: G.Gamepad_Start,
      }),
    ];
  }

  if (subType === proto.SubType.Dancepad) {
    return [
      ps2Button(proto.PS2ButtonType.PS2ButtonDpadUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonDpadDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonDpadLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonDpadRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonCross, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonCircle, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_B,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonTriangle, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Y,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonSquare, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_X,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonSelect, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonStart, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  if (
    isGuitar ||
    subType === proto.SubType.GuitarHeroGuitar ||
    subType === proto.SubType.RockBandGuitar
  ) {
    if (subType === proto.SubType.RockBandGuitar) {
      return [
        ps2Axis(
          proto.PS2AxisType.PS2AxisGuitarWhammy,
          deviceId,
          { rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Whammy },
          0
        ),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarGreen, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Green,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarRed, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Red,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarYellow, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Yellow,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarBlue, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Blue,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarOrange, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Orange,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarStrumUp, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarStrumDown, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarDpadUp, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarDpadDown, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarDpadLeft, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarDpadRight, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarSelect, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Back,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarStart, deviceId, {
          gamepadButton: proto.GamepadButtonType.Gamepad_Start,
        }),
        ps2ButtonAxis(proto.PS2ButtonType.PS2ButtonGuitarTilt, deviceId, {
          rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Tilt,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarTapGreen, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloGreen,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarTapRed, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloRed,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarTapYellow, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloYellow,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarTapBlue, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloBlue,
        }),
        ps2Button(proto.PS2ButtonType.PS2ButtonGuitarTapOrange, deviceId, {
          rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloOrange,
        }),
      ];
    }
    return [
      ps2Axis(
        proto.PS2AxisType.PS2AxisGuitarWhammy,
        deviceId,
        { ghAxis: proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Whammy },
        0
      ),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarGreen, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Green,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarRed, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Red,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarYellow, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Yellow,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarBlue, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Blue,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarOrange, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Orange,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarStrumUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarStrumDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarDpadUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarDpadDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarDpadLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarDpadRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarSelect, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarStart, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
      ps2ButtonAxis(proto.PS2ButtonType.PS2ButtonGuitarTilt, deviceId, {
        ghAxis: proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Tilt,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarTapGreen, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapGreen,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarTapRed, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapRed,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarTapYellow, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapYellow,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarTapBlue, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapBlue,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonGuitarTapOrange, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapOrange,
      }),
    ];
  }

  if (isTaiko || subType === proto.SubType.Taiko) {
    return [
      ps2Button(proto.PS2ButtonType.PS2ButtonTaikoRimLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonTaikoCenterLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonTaikoCenterRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonTaikoRimRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonSelect, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonStart, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  if (isMouse) {
    return [
      ps2Axis(
        proto.PS2AxisType.PS2AxisMouseX,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
        32767
      ),
      ps2Axis(
        proto.PS2AxisType.PS2AxisMouseY,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
        32767
      ),
      ps2Button(proto.PS2ButtonType.PS2ButtonMouseLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonMouseRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_B,
      }),
    ];
  }

  if (isNegCon) {
    return [
      ps2Axis(
        proto.PS2AxisType.PS2AxisNegConTwist,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
        32767
      ),
      ps2Axis(
        proto.PS2AxisType.PS2AxisNegConI,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger },
        0
      ),
      ps2Axis(
        proto.PS2AxisType.PS2AxisNegConIi,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger },
        0
      ),
      ps2Axis(
        proto.PS2AxisType.PS2AxisNegConL,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger },
        0
      ),
      ps2Button(proto.PS2ButtonType.PS2ButtonNegConA, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonNegConB, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_B,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonNegConStart, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonNegConR, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
      }),
    ];
  }

  if (isJogCon) {
    return [
      ps2Axis(
        proto.PS2AxisType.PS2AxisJogConWheel,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
        32767
      ),
      ps2Button(proto.PS2ButtonType.PS2ButtonCross, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonCircle, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_B,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonSquare, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_X,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonTriangle, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Y,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonDpadUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonDpadDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonDpadLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonDpadRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonL1, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonR1, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
      }),
      ps2TriggerButton(proto.PS2ButtonType.PS2ButtonL2, deviceId, {
        gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger,
      }),
      ps2TriggerButton(proto.PS2ButtonType.PS2ButtonR2, deviceId, {
        gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonSelect, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonStart, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  if (isFishingRod) {
    return [
      ps2Axis(
        proto.PS2AxisType.PS2AxisLeftStickX,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
        32767
      ),
      ps2Axis(
        proto.PS2AxisType.PS2AxisLeftStickY,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
        32767
      ),
      ps2Axis(
        proto.PS2AxisType.PS2AxisFishingReel,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickY },
        32767
      ),
      ps2Button(proto.PS2ButtonType.PS2ButtonCross, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonCircle, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_B,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonSquare, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_X,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonTriangle, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Y,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonL1, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonR1, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
      }),
      ps2TriggerButton(proto.PS2ButtonType.PS2ButtonL2, deviceId, {
        gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger,
      }),
      ps2TriggerButton(proto.PS2ButtonType.PS2ButtonR2, deviceId, {
        gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonL3, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_LeftThumbClick,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonSelect, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonStart, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  if (isGunCon) {
    return [
      ps2Axis(
        proto.PS2AxisType.PS2AxisGunConHSync,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
        32767
      ),
      ps2Axis(
        proto.PS2AxisType.PS2AxisGunConVSync,
        deviceId,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
        32767
      ),
      ps2Button(proto.PS2ButtonType.PS2ButtonCross, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonCircle, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_B,
      }),
      ps2Button(proto.PS2ButtonType.PS2ButtonStart, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
    ];
  }

  const standardButtons: proto.IMapping[] = [
    ps2Button(proto.PS2ButtonType.PS2ButtonCross, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_A,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonCircle, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_B,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonSquare, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_X,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonTriangle, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_Y,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonDpadUp, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonDpadDown, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonDpadLeft, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonDpadRight, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonL1, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonR1, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
    }),
    ps2TriggerButton(proto.PS2ButtonType.PS2ButtonL2, deviceId, {
      gamepadAxis: proto.GamepadAxisType.Gamepad_LeftTrigger,
    }),
    ps2TriggerButton(proto.PS2ButtonType.PS2ButtonR2, deviceId, {
      gamepadAxis: proto.GamepadAxisType.Gamepad_RightTrigger,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonSelect, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_Back,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonStart, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_Start,
    }),
  ];

  if (isDigital) {
    return standardButtons;
  }

  const sticks: proto.IMapping[] = [
    ps2Axis(
      proto.PS2AxisType.PS2AxisLeftStickX,
      deviceId,
      { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
      32767
    ),
    ps2Axis(
      proto.PS2AxisType.PS2AxisLeftStickY,
      deviceId,
      { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
      32767
    ),
    ps2Axis(
      proto.PS2AxisType.PS2AxisRightStickX,
      deviceId,
      { gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickX },
      32767
    ),
    ps2Axis(
      proto.PS2AxisType.PS2AxisRightStickY,
      deviceId,
      { gamepadAxis: proto.GamepadAxisType.Gamepad_RightStickY },
      32767
    ),
    ps2Button(proto.PS2ButtonType.PS2ButtonL3, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_LeftThumbClick,
    }),
    ps2Button(proto.PS2ButtonType.PS2ButtonR3, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_RightThumbClick,
    }),
  ];

  return [...sticks, ...standardButtons];
}

// ---------------------------------------------------------------------------
// 4. CRKD Hardware Defaults (`crkdNeck`, `crkdDrum`)
// ---------------------------------------------------------------------------
export function getCrkdNeckDefaults(subType: proto.SubType, deviceId: number): proto.IMapping[] {
  if (subType === proto.SubType.RockBandGuitar) {
    return [
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdGreen, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Green,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdRed, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Red,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdYellow, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Yellow,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdBlue, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Blue,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdOrange, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Orange,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdSoloGreen, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloGreen,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdSoloRed, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloRed,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdSoloYellow, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloYellow,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdSoloBlue, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloBlue,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdSoloOrange, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloOrange,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
      }),
    ];
  }

  if (subType === proto.SubType.GuitarHeroGuitar) {
    return [
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdGreen, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Green,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdRed, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Red,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdYellow, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Yellow,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdBlue, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Blue,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdOrange, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Orange,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdSoloGreen, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapGreen,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdSoloRed, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapRed,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdSoloYellow, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapYellow,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdSoloBlue, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapBlue,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdSoloOrange, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapOrange,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
      }),
    ];
  }

  // Fallback to Gamepad
  return [
    crkdNeckButton(proto.CrkdNeckButtonType.CrkdGreen, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_A,
    }),
    crkdNeckButton(proto.CrkdNeckButtonType.CrkdRed, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_B,
    }),
    crkdNeckButton(proto.CrkdNeckButtonType.CrkdYellow, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_X,
    }),
    crkdNeckButton(proto.CrkdNeckButtonType.CrkdBlue, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_Y,
    }),
    crkdNeckButton(proto.CrkdNeckButtonType.CrkdOrange, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
    }),
    crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadUp, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
    }),
    crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadDown, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
    }),
    crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadLeft, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
    }),
    crkdNeckButton(proto.CrkdNeckButtonType.CrkdDpadRight, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
    }),
  ];
}

export function getCrkdDrumDefaults(subType: proto.SubType, deviceId: number): proto.IMapping[] {
  if (subType === proto.SubType.RockBandDrums) {
    return [
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdRedPad,
        deviceId,
        { rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_RedPad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdYellowPad,
        deviceId,
        { rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_YellowPad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdBluePad,
        deviceId,
        { rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_BluePad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdGreenPad,
        deviceId,
        { rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_GreenPad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdYellowCymbal,
        deviceId,
        { rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_YellowCymbal },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdBlueCymbal,
        deviceId,
        { rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_BlueCymbal },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdGreenCymbal,
        deviceId,
        { rbDrumAxis: proto.RockBandDrumsAxisType.RockBandDrums_GreenCymbal },
        0
      ),
      {
        mapping: { rbDrumButton: proto.RockBandDrumsButtonType.RockBandDrums_Kick1Pedal },
        input: { crkdDrum: { axis: proto.CrkdDrumAxisType.CrkdKick1, deviceid: deviceId } },
      },
      {
        mapping: { rbDrumButton: proto.RockBandDrumsButtonType.RockBandDrums_Kick2Pedal },
        input: { crkdDrum: { axis: proto.CrkdDrumAxisType.CrkdKick2, deviceid: deviceId } },
      },
    ];
  }

  if (subType === proto.SubType.GuitarHeroDrums) {
    return [
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdGreenPad,
        deviceId,
        { ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_GreenPad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdRedPad,
        deviceId,
        { ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_RedPad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdYellowPad,
        deviceId,
        { ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_YellowPad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdBluePad,
        deviceId,
        { ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_BluePad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdGreenCymbal,
        deviceId,
        { ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_GreenPad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdBlueCymbal,
        deviceId,
        { ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_YellowPad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdYellowCymbal,
        deviceId,
        { ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_BluePad },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdKick1,
        deviceId,
        { ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_KickPedal },
        0
      ),
      crkdDrumAxis(
        proto.CrkdDrumAxisType.CrkdKick2,
        deviceId,
        { ghDrumAxis: proto.GuitarHeroDrumsAxisType.GuitarHeroDrums_KickPedal },
        0
      ),
    ];
  }

  // Fallback to Gamepad
  return [
    {
      mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_B },
      input: { crkdDrum: { axis: proto.CrkdDrumAxisType.CrkdRedPad, deviceid: deviceId } },
    },
    {
      mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_X },
      input: { crkdDrum: { axis: proto.CrkdDrumAxisType.CrkdYellowPad, deviceid: deviceId } },
    },
    {
      mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_Y },
      input: { crkdDrum: { axis: proto.CrkdDrumAxisType.CrkdBluePad, deviceid: deviceId } },
    },
    {
      mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_A },
      input: { crkdDrum: { axis: proto.CrkdDrumAxisType.CrkdGreenPad, deviceid: deviceId } },
    },
    {
      mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder },
      input: { crkdDrum: { axis: proto.CrkdDrumAxisType.CrkdKick1, deviceid: deviceId } },
    },
    {
      mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder },
      input: { crkdDrum: { axis: proto.CrkdDrumAxisType.CrkdKick2, deviceid: deviceId } },
    },
  ];
}

// ---------------------------------------------------------------------------
// 5. GH5 Neck Defaults (`gh5Neck`)
// ---------------------------------------------------------------------------
export function getGh5NeckDefaults(subType: proto.SubType, deviceId: number): proto.IMapping[] {
  if (subType === proto.SubType.RockBandGuitar) {
    return [
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5Green, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Green,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5Red, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Red,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5Yellow, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Yellow,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5Blue, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Blue,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5Orange, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Orange,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5TapGreen, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloGreen,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5TapRed, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloRed,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5TapYellow, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloYellow,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5TapBlue, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloBlue,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5TapOrange, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloOrange,
      }),
    ];
  }

  if (subType === proto.SubType.GuitarHeroGuitar) {
    return [
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5Green, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Green,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5Red, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Red,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5Yellow, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Yellow,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5Blue, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Blue,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5Orange, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Orange,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5TapGreen, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapGreen,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5TapRed, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapRed,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5TapYellow, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapYellow,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5TapBlue, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapBlue,
      }),
      gh5NeckButton(proto.Gh5NeckButtonType.Gh5TapOrange, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapOrange,
      }),
    ];
  }

  // Fallback to Gamepad
  return [
    gh5NeckButton(proto.Gh5NeckButtonType.Gh5Green, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_A,
    }),
    gh5NeckButton(proto.Gh5NeckButtonType.Gh5Red, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_B,
    }),
    gh5NeckButton(proto.Gh5NeckButtonType.Gh5Yellow, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_X,
    }),
    gh5NeckButton(proto.Gh5NeckButtonType.Gh5Blue, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_Y,
    }),
    gh5NeckButton(proto.Gh5NeckButtonType.Gh5Orange, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
    }),
  ];
}

// ---------------------------------------------------------------------------
// 5.4. DJ Hero Turntable Platter Defaults (`djhTurntable`)
// ---------------------------------------------------------------------------
export function getDjhPlatterDefaults(
  subType: proto.SubType,
  deviceId: number,
  deviceStatus?: DeviceStatusLike
): proto.IMapping[] {
  if (subType !== proto.SubType.DjHeroTurntable) {
    return [];
  }
  const T = proto.DJHTurntableButtonType;
  const left = deviceStatus?.device?.djhTurntable?.left ?? true;
  const platter = (type: proto.DJHeroPlatterInputType) => ({
    djhPlatter: { type, deviceid: deviceId },
  });
  return [
    {
      mapping: {
        djhAxis: left
          ? proto.DJHTurntableAxisType.DJHTurntable_LeftVelocity
          : proto.DJHTurntableAxisType.DJHTurntable_RightVelocity,
      },
      input: platter(proto.DJHeroPlatterInputType.DJHeroPlatterVelocity),
      min: 0,
      max: 65535,
      center: 32768,
    },
    {
      mapping: { djhButton: left ? T.DJHTurntable_LeftGreen : T.DJHTurntable_RightGreen },
      input: platter(proto.DJHeroPlatterInputType.DJHeroPlatterGreen),
    },
    {
      mapping: { djhButton: left ? T.DJHTurntable_LeftRed : T.DJHTurntable_RightRed },
      input: platter(proto.DJHeroPlatterInputType.DJHeroPlatterRed),
    },
    {
      mapping: { djhButton: left ? T.DJHTurntable_LeftBlue : T.DJHTurntable_RightBlue },
      input: platter(proto.DJHeroPlatterInputType.DJHeroPlatterBlue),
    },
  ];
}

// ---------------------------------------------------------------------------
// 5.5. Crazy Guitar Neck Defaults (`crazyGuitarNeck`)
// ---------------------------------------------------------------------------
const CRAZY_NECK_FRETS = [
  proto.CrazyGuitarNeckButtonType.CrazyGuitarNeckGreen,
  proto.CrazyGuitarNeckButtonType.CrazyGuitarNeckRed,
  proto.CrazyGuitarNeckButtonType.CrazyGuitarNeckYellow,
  proto.CrazyGuitarNeckButtonType.CrazyGuitarNeckBlue,
  proto.CrazyGuitarNeckButtonType.CrazyGuitarNeckOrange,
];
const CRAZY_NECK_SOLO_FRETS = [
  proto.CrazyGuitarNeckButtonType.CrazyGuitarNeckSoloGreen,
  proto.CrazyGuitarNeckButtonType.CrazyGuitarNeckSoloRed,
  proto.CrazyGuitarNeckButtonType.CrazyGuitarNeckSoloYellow,
  proto.CrazyGuitarNeckButtonType.CrazyGuitarNeckSoloBlue,
  proto.CrazyGuitarNeckButtonType.CrazyGuitarNeckSoloOrange,
];

function crazyNeckButton(
  button: proto.CrazyGuitarNeckButtonType,
  deviceid: number,
  output: proto.IOutput
): proto.IMapping {
  return { mapping: output, input: { crazyGuitarNeck: { button, deviceid } } };
}

export function getCrazyGuitarNeckDefaults(
  subType: proto.SubType,
  deviceId: number
): proto.IMapping[] {
  if (subType === proto.SubType.RockBandGuitar) {
    const frets = [
      proto.RockBandGuitarButtonType.RockBandGuitar_Green,
      proto.RockBandGuitarButtonType.RockBandGuitar_Red,
      proto.RockBandGuitarButtonType.RockBandGuitar_Yellow,
      proto.RockBandGuitarButtonType.RockBandGuitar_Blue,
      proto.RockBandGuitarButtonType.RockBandGuitar_Orange,
    ];
    const soloFrets = [
      proto.RockBandGuitarButtonType.RockBandGuitar_SoloGreen,
      proto.RockBandGuitarButtonType.RockBandGuitar_SoloRed,
      proto.RockBandGuitarButtonType.RockBandGuitar_SoloYellow,
      proto.RockBandGuitarButtonType.RockBandGuitar_SoloBlue,
      proto.RockBandGuitarButtonType.RockBandGuitar_SoloOrange,
    ];
    return [
      ...CRAZY_NECK_FRETS.map((b, i) => crazyNeckButton(b, deviceId, { rbButton: frets[i] })),
      ...CRAZY_NECK_SOLO_FRETS.map((b, i) =>
        crazyNeckButton(b, deviceId, { rbButton: soloFrets[i] })
      ),
    ];
  }

  if (subType === proto.SubType.GuitarHeroGuitar) {
    // Guitar Hero has no solo frets, so they play as normal frets
    const frets = [
      proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Green,
      proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Red,
      proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Yellow,
      proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Blue,
      proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Orange,
    ];
    return [...CRAZY_NECK_FRETS, ...CRAZY_NECK_SOLO_FRETS].map((b, i) =>
      crazyNeckButton(b, deviceId, { ghButton: frets[i % 5] })
    );
  }

  // Fallback to Gamepad, laid out like the GH5 neck's fallback
  const buttons = [
    proto.GamepadButtonType.Gamepad_A,
    proto.GamepadButtonType.Gamepad_B,
    proto.GamepadButtonType.Gamepad_X,
    proto.GamepadButtonType.Gamepad_Y,
    proto.GamepadButtonType.Gamepad_LeftShoulder,
  ];
  return CRAZY_NECK_FRETS.map((b, i) =>
    crazyNeckButton(b, deviceId, { gamepadButton: buttons[i] })
  );
}

// ---------------------------------------------------------------------------
// 5.6. Protar Neck Defaults (`protarNeck`)
// ---------------------------------------------------------------------------
export function getProtarNeckDefaults(subType: proto.SubType, deviceId: number): proto.IMapping[] {
  if (subType === proto.SubType.ProGuitarMustang || subType === proto.SubType.ProGuitarSquier) {
    return [
      protarNeckAxis(proto.ProGuitarNeckAxisType.ProGuitarNeckLowEFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_LowEFret,
      }),
      protarNeckAxis(proto.ProGuitarNeckAxisType.ProGuitarNeckAFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_AFret,
      }),
      protarNeckAxis(proto.ProGuitarNeckAxisType.ProGuitarNeckDFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_DFret,
      }),
      protarNeckAxis(proto.ProGuitarNeckAxisType.ProGuitarNeckGFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_GFret,
      }),
      protarNeckAxis(proto.ProGuitarNeckAxisType.ProGuitarNeckBFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_BFret,
      }),
      protarNeckAxis(proto.ProGuitarNeckAxisType.ProGuitarNeckHighEFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_HighEFret,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckGreen, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Green,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckRed, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Red,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckYellow, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Yellow,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckBlue, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Blue,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckOrange, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Orange,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloGreen, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_SoloGreen,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloRed, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_SoloRed,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloYellow, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_SoloYellow,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloBlue, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_SoloBlue,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloOrange, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_SoloOrange,
      }),
    ];
  }

  if (subType === proto.SubType.RockBandGuitar) {
    return [
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckGreen, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Green,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckRed, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Red,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckYellow, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Yellow,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckBlue, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Blue,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckOrange, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Orange,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloGreen, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloGreen,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloRed, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloRed,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloYellow, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloYellow,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloBlue, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloBlue,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloOrange, deviceId, {
        rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloOrange,
      }),
    ];
  }

  if (subType === proto.SubType.GuitarHeroGuitar) {
    return [
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckGreen, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Green,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckRed, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Red,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckYellow, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Yellow,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckBlue, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Blue,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckOrange, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Orange,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloGreen, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapGreen,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloRed, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapRed,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloYellow, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapYellow,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloBlue, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapBlue,
      }),
      protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckSoloOrange, deviceId, {
        ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapOrange,
      }),
    ];
  }

  // Fallback to Gamepad
  return [
    protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckGreen, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_A,
    }),
    protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckRed, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_B,
    }),
    protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckYellow, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_X,
    }),
    protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckBlue, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_Y,
    }),
    protarNeckButton(proto.ProGuitarNeckButtonType.ProGuitarNeckOrange, deviceId, {
      gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder,
    }),
  ];
}

// ---------------------------------------------------------------------------
// 6. MIDI Drum Defaults (`midiSerial`, `bhDrum`, `worldTourDrum`)
// ---------------------------------------------------------------------------
export function getMidiDrumDefaults(subType: proto.SubType, deviceId: number): proto.IMapping[] {
  if (subType === proto.SubType.Midi) {
    return [midiPassthroughMapping(deviceId)];
  }
  if (subType === proto.SubType.RockBandDrums) {
    // The notes the Rock Band 3 MIDI Pro Adapter (and RPCS3's emulation of it) takes for each pad, on
    // channel 10. The first of each is the General MIDI one, the rest are other kits' alternatives.
    const pad = (notes: number[], axis: proto.RockBandDrumsAxisType) =>
      notes.map((note) => midiNoteAxis(note, deviceId, { rbDrumAxis: axis }));
    const pedal = (notes: number[], button: proto.RockBandDrumsButtonType) =>
      notes.map((note) => midiNoteButton(note, deviceId, { rbDrumButton: button }));
    const axis = proto.RockBandDrumsAxisType;
    return [
      // Snare, and its rim
      ...pad([38, 40, 31, 34, 37, 39], axis.RockBandDrums_RedPad),
      // High tom
      ...pad([48, 50], axis.RockBandDrums_YellowPad),
      // Hi-hat, closed and open
      ...pad([42, 46, 22, 26, 54], axis.RockBandDrums_YellowCymbal),
      // Low tom
      ...pad([45, 47], axis.RockBandDrums_BluePad),
      // Ride
      ...pad([51, 59, 53, 56], axis.RockBandDrums_BlueCymbal),
      // Floor tom
      ...pad([43, 41], axis.RockBandDrums_GreenPad),
      // Crash
      ...pad([49, 57, 52, 55], axis.RockBandDrums_GreenCymbal),
      // Kick
      ...pedal([36, 35, 33], proto.RockBandDrumsButtonType.RockBandDrums_Kick1Pedal),
      // The hi-hat pedal is the second kick, including when it's only part way down
      ...pedal([44, 23], proto.RockBandDrumsButtonType.RockBandDrums_Kick2Pedal),
    ];
  }

  if (subType === proto.SubType.GuitarHeroDrums) {
    // A Guitar Hero kit's own notes first, then other kits' General MIDI notes for the same drum, as long as
    // they aren't another pad's Guitar Hero note
    const pad = (notes: number[], axis: proto.GuitarHeroDrumsAxisType) =>
      notes.map((note) => midiNoteAxis(note, deviceId, { ghDrumAxis: axis }));
    const axis = proto.GuitarHeroDrumsAxisType;
    return [
      // Snare, and its rim
      ...pad([GH_DRUM_NOTES.red, 40], axis.GuitarHeroDrums_RedPad),
      // Hi-hat, open and closed
      ...pad([GH_DRUM_NOTES.yellow, 42], axis.GuitarHeroDrums_YellowPad),
      // High tom
      ...pad([GH_DRUM_NOTES.blue, 50], axis.GuitarHeroDrums_BluePad),
      // Crash and ride
      ...pad([GH_DRUM_NOTES.orange, 51, 57], axis.GuitarHeroDrums_OrangePad),
      // Low and floor toms
      ...pad([GH_DRUM_NOTES.green, 43, 41], axis.GuitarHeroDrums_GreenPad),
      // Kick
      ...pad([GH_DRUM_NOTES.kick, 35], axis.GuitarHeroDrums_KickPedal),
    ];
  }

  if (subType === proto.SubType.Taiko) {
    return [
      midiNoteButton(38, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft }),
      midiNoteButton(43, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_A }),
      midiNoteButton(42, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder }),
      midiNoteButton(46, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder }),
      midiNoteButton(49, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
      }),
      midiNoteButton(51, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder,
      }),
    ];
  }

  if (subType === proto.SubType.KeyboardMania) {
    return [
      // 24 Keys starting from root MIDI note 48 (C3), Channel 1, like the real controller
      midiNoteButton(48, deviceId, { proKeyMultiple: 24 }, 1),
    ];
  }

  if (subType === proto.SubType.ProKeys) {
    // Read the way the Rock Band 3 MIDI Pro Adapter (and RPCS3's emulation of it) reads a keyboard, all on
    // channel 1, which is also what a Pro Keys on the USB port plays through a MIDI passthrough
    const button = (note: number, output: proto.IOutput) =>
      midiNoteButton(note, deviceId, output, 1);
    const gamepad = (note: number, b: proto.GamepadButtonType) =>
      button(note, { gamepadButton: b });
    const overdrive = { proKeyboardButton: proto.ProKeyboardButtonType.ProKeyboardOverdrive };
    return [
      // 25 keys from C3 (48)
      button(48, { proKeyMultiple: 25 }),
      // The touch strip is a pitch bend, how far it is from the middle being where it's touched
      midiPitchBendAxis(
        deviceId,
        { proKeyboardAxis: proto.ProKeyboardAxisType.ProKeyboardTouchPad },
        1
      ),
      // Overdrive: its own note, or the sustain pedal or mod wheel past 40
      button(45, overdrive),
      midiCcButton(64, deviceId, overdrive),
      midiCcButton(1, deviceId, overdrive),
      // Buttons are the notes below the keys
      gamepad(44, proto.GamepadButtonType.Gamepad_A),
      gamepad(42, proto.GamepadButtonType.Gamepad_B),
      gamepad(39, proto.GamepadButtonType.Gamepad_X),
      gamepad(37, proto.GamepadButtonType.Gamepad_Y),
      gamepad(46, proto.GamepadButtonType.Gamepad_Start),
      gamepad(36, proto.GamepadButtonType.Gamepad_Back),
      gamepad(41, proto.GamepadButtonType.Gamepad_DpadUp),
      gamepad(43, proto.GamepadButtonType.Gamepad_DpadDown),
      gamepad(38, proto.GamepadButtonType.Gamepad_DpadLeft),
      gamepad(40, proto.GamepadButtonType.Gamepad_DpadRight),
    ];
  }

  if (subType === proto.SubType.ProGuitarMustang || subType === proto.SubType.ProGuitarSquier) {
    return [
      // Fret axes
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_LowEFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_LowEFret,
      }),
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_AFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_AFret,
      }),
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_DFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_DFret,
      }),
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_GFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_GFret,
      }),
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_BFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_BFret,
      }),
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_HighEFret, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_HighEFret,
      }),
      // Velocity axes
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_LowEFretVelocity, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_LowEFretVelocity,
      }),
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_AFretVelocity, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_AFretVelocity,
      }),
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_DFretVelocity, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_DFretVelocity,
      }),
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_GFretVelocity, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_GFretVelocity,
      }),
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_BFretVelocity, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_BFretVelocity,
      }),
      midiProGuitarAxis(proto.ProGuitarAxisType.ProGuitar_HighEFretVelocity, deviceId, {
        proAxis: proto.ProGuitarAxisType.ProGuitar_HighEFretVelocity,
      }),
      // Tilt
      midiProGuitarAxis(
        proto.ProGuitarAxisType.ProGuitar_Tilt,
        deviceId,
        { proAxis: proto.ProGuitarAxisType.ProGuitar_Tilt },
        32767
      ),
      // Pedal
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_Pedal, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Pedal,
      }),
      // 5-fret buttons
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_Green, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Green,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_Red, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Red,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_Yellow, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Yellow,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_Blue, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Blue,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_Orange, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_Orange,
      }),
      // Solo frets
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_SoloGreen, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_SoloGreen,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_SoloRed, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_SoloRed,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_SoloYellow, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_SoloYellow,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_SoloBlue, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_SoloBlue,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_SoloOrange, deviceId, {
        proButton: proto.ProGuitarButtonType.ProGuitar_SoloOrange,
      }),
      // Navigation / Gamepad buttons
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_A, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_A,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_B, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_B,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_X, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_X,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_Y, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Y,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_DpadUp, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_DpadDown, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_DpadLeft, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_DpadRight, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_Back, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Back,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_Start, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Start,
      }),
      midiProGuitarButton(proto.ProGuitarMidiButtonType.ProGuitarMidi_Guide, deviceId, {
        gamepadButton: proto.GamepadButtonType.Gamepad_Guide,
      }),
    ];
  }

  // Fallback to Gamepad
  return [
    midiNoteButton(38, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_B }),
    midiNoteButton(46, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_Y }),
    midiNoteButton(48, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_Y }),
    midiNoteButton(45, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_X }),
    midiNoteButton(51, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_X }),
    midiNoteButton(43, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_A }),
    midiNoteButton(49, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_A }),
    midiNoteButton(36, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder }),
    midiNoteButton(44, deviceId, { gamepadButton: proto.GamepadButtonType.Gamepad_RightShoulder }),
  ];
}

export const getMidiDefaults = getMidiDrumDefaults;

// ---------------------------------------------------------------------------
// 7. USB Host & Bluetooth Defaults (Pass-through based on SubType)
// ---------------------------------------------------------------------------

// What an instrument output does, so a host device's inputs can be sent to the equivalent
// output when the profile emulates a different kind of instrument
type OutputRole =
  | 'green'
  | 'red'
  | 'yellow'
  | 'blue'
  | 'orange'
  | 'soloGreen'
  | 'soloRed'
  | 'soloYellow'
  | 'soloBlue'
  | 'soloOrange'
  | 'pedal'
  | 'whammy'
  | 'tilt'
  | 'pickup';

const GH_GUITAR_ROLES: Partial<Record<OutputRole, proto.IOutput>> = {
  green: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Green },
  red: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Red },
  yellow: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Yellow },
  blue: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Blue },
  orange: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Orange },
  // the tap frets are the closest thing GH has to the solo frets
  soloGreen: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapGreen },
  soloRed: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapRed },
  soloYellow: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapYellow },
  soloBlue: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapBlue },
  soloOrange: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapOrange },
  pedal: { ghButton: proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_Pedal },
  whammy: { ghAxis: proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Whammy },
  tilt: { ghAxis: proto.GuitarHeroGuitarAxisType.GuitarHeroGuitar_Tilt },
};

const RB_GUITAR_ROLES: Partial<Record<OutputRole, proto.IOutput>> = {
  green: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Green },
  red: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Red },
  yellow: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Yellow },
  blue: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Blue },
  orange: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Orange },
  soloGreen: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloGreen },
  soloRed: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloRed },
  soloYellow: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloYellow },
  soloBlue: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloBlue },
  soloOrange: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_SoloOrange },
  pedal: { rbButton: proto.RockBandGuitarButtonType.RockBandGuitar_Pedal },
  whammy: { rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Whammy },
  tilt: { rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Tilt },
  pickup: { rbAxis: proto.RockBandGuitarAxisType.RockBandGuitar_Pickup },
};

const PRO_GUITAR_ROLES: Partial<Record<OutputRole, proto.IOutput>> = {
  green: { proButton: proto.ProGuitarButtonType.ProGuitar_Green },
  red: { proButton: proto.ProGuitarButtonType.ProGuitar_Red },
  yellow: { proButton: proto.ProGuitarButtonType.ProGuitar_Yellow },
  blue: { proButton: proto.ProGuitarButtonType.ProGuitar_Blue },
  orange: { proButton: proto.ProGuitarButtonType.ProGuitar_Orange },
  soloGreen: { proButton: proto.ProGuitarButtonType.ProGuitar_SoloGreen },
  soloRed: { proButton: proto.ProGuitarButtonType.ProGuitar_SoloRed },
  soloYellow: { proButton: proto.ProGuitarButtonType.ProGuitar_SoloYellow },
  soloBlue: { proButton: proto.ProGuitarButtonType.ProGuitar_SoloBlue },
  soloOrange: { proButton: proto.ProGuitarButtonType.ProGuitar_SoloOrange },
  pedal: { proButton: proto.ProGuitarButtonType.ProGuitar_Pedal },
  tilt: { proAxis: proto.ProGuitarAxisType.ProGuitar_Tilt },
};

const GAMEPAD_ROLES: Partial<Record<OutputRole, proto.IOutput>> = {
  green: { gamepadButton: proto.GamepadButtonType.Gamepad_A },
  red: { gamepadButton: proto.GamepadButtonType.Gamepad_B },
  yellow: { gamepadButton: proto.GamepadButtonType.Gamepad_Y },
  blue: { gamepadButton: proto.GamepadButtonType.Gamepad_X },
  orange: { gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder },
  soloGreen: { gamepadButton: proto.GamepadButtonType.Gamepad_A },
  soloRed: { gamepadButton: proto.GamepadButtonType.Gamepad_B },
  soloYellow: { gamepadButton: proto.GamepadButtonType.Gamepad_Y },
  soloBlue: { gamepadButton: proto.GamepadButtonType.Gamepad_X },
  soloOrange: { gamepadButton: proto.GamepadButtonType.Gamepad_LeftShoulder },
};

function outputRoles(
  subType: proto.SubType
): Partial<Record<OutputRole, proto.IOutput>> | undefined {
  switch (subType) {
    case proto.SubType.GuitarHeroGuitar:
      return GH_GUITAR_ROLES;
    case proto.SubType.RockBandGuitar:
    case proto.SubType.PowerGigGuitar:
      return RB_GUITAR_ROLES;
    case proto.SubType.ProGuitarMustang:
    case proto.SubType.ProGuitarSquier:
      return PRO_GUITAR_ROLES;
    case proto.SubType.Gamepad:
    case proto.SubType.FightStick:
      return GAMEPAD_ROLES;
    default:
      return undefined;
  }
}

function sameOutput(a: proto.IOutput, b: proto.IOutput): boolean {
  const entries = (o: proto.IOutput) => Object.entries(o).filter(([, v]) => v != null);
  const ea = entries(a);
  const eb = entries(b);
  return ea.length === eb.length && ea.every(([k, v]) => (b as Record<string, unknown>)[k] === v);
}

// Converts an output of the host device's type to the equivalent output of the emulated type.
// Gamepad outputs work for every type, so they are kept as is. Returns undefined when the
// emulated type has no equivalent, as the output would otherwise be written into the wrong report.
export function convertHostOutput(
  output: proto.IOutput,
  hostType: proto.SubType,
  emulatedType: proto.SubType
): proto.IOutput | undefined {
  if (emulatedType === proto.SubType.KeyboardMania && hostType !== emulatedType) {
    return convertToKeyboardMania(output);
  }
  if (hostType === emulatedType) {
    return output;
  }
  // A wheel's steering and pedals are gamepad axes to everything else, and the reverse
  const wheelOutput = convertWheelOutput(output, emulatedType);
  if (wheelOutput !== output || output.gamepadButton != null || output.gamepadAxis != null) {
    return wheelOutput;
  }
  // Power Gig guitars have strings too, which are sent with the pro guitar's outputs
  if (
    emulatedType === proto.SubType.PowerGigGuitar &&
    output.proAxis != null &&
    isGuitarStringAxis(output.proAxis)
  ) {
    return output;
  }
  const hostRoles = outputRoles(hostType);
  const emulatedRoles = outputRoles(emulatedType);
  if (!hostRoles || !emulatedRoles) {
    return undefined;
  }
  const role = (Object.keys(hostRoles) as OutputRole[]).find((r) =>
    sameOutput(hostRoles[r]!, output)
  );
  return role ? emulatedRoles[role] : undefined;
}

const KEYBOARDMANIA_KEY_COUNT = 24;
const KEYBOARDMANIA_GAMEPAD: Partial<
  Record<proto.GamepadButtonType, proto.KeyboardManiaButtonType>
> = {
  [proto.GamepadButtonType.Gamepad_Start]: proto.KeyboardManiaButtonType.KeyboardMania_Start,
  [proto.GamepadButtonType.Gamepad_Back]: proto.KeyboardManiaButtonType.KeyboardMania_Select,
  [proto.GamepadButtonType.Gamepad_DpadUp]: proto.KeyboardManiaButtonType.KeyboardMania_WheelUp,
  [proto.GamepadButtonType.Gamepad_DpadDown]: proto.KeyboardManiaButtonType.KeyboardMania_WheelDown,
};

// KeyboardMania only has its own report, so gamepad outputs are converted too. Its two octaves
// are the first 24 keys of a pro keyboard, the top C has nowhere to go.
function convertToKeyboardMania(output: proto.IOutput): proto.IOutput | undefined {
  if (output.proKeyMultiple != null) {
    return { proKeyMultiple: Math.min(output.proKeyMultiple, KEYBOARDMANIA_KEY_COUNT) };
  }
  if (output.proKeySingle != null) {
    return output.proKeySingle >= 1 && output.proKeySingle <= KEYBOARDMANIA_KEY_COUNT
      ? { kbmButton: output.proKeySingle as proto.KeyboardManiaButtonType }
      : undefined;
  }
  if (output.kbmButton != null) {
    return output;
  }
  const kbmButton =
    output.gamepadButton != null ? KEYBOARDMANIA_GAMEPAD[output.gamepadButton] : undefined;
  return kbmButton != null ? { kbmButton } : undefined;
}

const MOTION_AXES = [
  proto.GamepadAxisType.Gamepad_AccelX,
  proto.GamepadAxisType.Gamepad_AccelY,
  proto.GamepadAxisType.Gamepad_AccelZ,
  proto.GamepadAxisType.Gamepad_GyroX,
  proto.GamepadAxisType.Gamepad_GyroY,
  proto.GamepadAxisType.Gamepad_GyroZ,
];

// The PS3 and 360 uDraw only have an accelerometer
const ACCEL_AXES = MOTION_AXES.slice(0, 3);

// Hosts read motion in the same scale outputs use, so it passes through uncalibrated. Controllers
// without motion leave it to the output's resting pose.
const motionDefaults = (
  axes: proto.GamepadAxisType[],
  makeInput: (output: proto.IOutput, analog: boolean) => proto.IInput
): proto.IMapping[] =>
  axes.map((gamepadAxis) => ({
    mapping: { gamepadAxis },
    input: makeInput({ gamepadAxis }, true),
    min: 0,
    max: 65535,
    center: 32767,
  }));

// Touchpad fingers, a Steam controller's left and right pads, as PS4 / PS5 touchpads send them
const TOUCH_AXES = [
  proto.GamepadAxisType.Gamepad_Touch1X,
  proto.GamepadAxisType.Gamepad_Touch1Y,
  proto.GamepadAxisType.Gamepad_Touch2X,
  proto.GamepadAxisType.Gamepad_Touch2Y,
];
const TOUCH_BUTTONS = [
  proto.GamepadButtonType.Gamepad_Touch1,
  proto.GamepadButtonType.Gamepad_Touch2,
];

// A gamepad as a pen: the left stick moves it, with its up at the top, and the right trigger presses it
// The PS3 and 360 uDraw have a gamepad's buttons, which their menus need, and an accelerometer. A PC's pen
// ignores them.
function getTabletExtraDefaults(
  makeInput: (output: proto.IOutput, analog: boolean) => proto.IInput
): proto.IMapping[] {
  const type = proto.GamepadButtonType;
  const buttons = [
    type.Gamepad_A,
    type.Gamepad_B,
    type.Gamepad_X,
    type.Gamepad_Y,
    type.Gamepad_DpadUp,
    type.Gamepad_DpadDown,
    type.Gamepad_DpadLeft,
    type.Gamepad_DpadRight,
    type.Gamepad_Back,
    type.Gamepad_Start,
    type.Gamepad_Guide,
  ].map((gamepadButton) => ({
    mapping: { gamepadButton },
    input: makeInput({ gamepadButton }, false),
  }));
  return [...buttons, ...motionDefaults(ACCEL_AXES, makeInput)];
}

function getGamepadPenDefaults(
  makeInput: (output: proto.IOutput, analog: boolean) => proto.IInput
): proto.IMapping[] {
  const { Gamepad_LeftStickX, Gamepad_LeftStickY, Gamepad_RightTrigger } = proto.GamepadAxisType;
  const { Tablet_PenX, Tablet_PenY, Tablet_PenPressure } = proto.TabletAxisType;
  const { Gamepad_A, Gamepad_B } = proto.GamepadButtonType;
  const { Tablet_PenButton1, Tablet_PenButton2 } = proto.TabletButtonType;
  const axis = (gamepadAxis: proto.GamepadAxisType, tabletAxis: proto.TabletAxisType) => ({
    mapping: { tabletAxis },
    input: makeInput({ gamepadAxis }, true),
    min: 0,
    max: 65535,
    center: 0,
  });
  const button = (
    gamepadButton: proto.GamepadButtonType,
    tabletButton: proto.TabletButtonType
  ) => ({
    mapping: { tabletButton },
    input: makeInput({ gamepadButton }, false),
  });
  return [
    axis(Gamepad_LeftStickX, Tablet_PenX),
    { ...axis(Gamepad_LeftStickY, Tablet_PenY), min: 65535, max: 0 },
    axis(Gamepad_RightTrigger, Tablet_PenPressure),
    button(Gamepad_A, Tablet_PenButton1),
    button(Gamepad_B, Tablet_PenButton2),
    ...getTabletExtraDefaults(makeInput),
  ];
}

// The input side always uses the host device's own outputs, as that is how the firmware
// decodes the host device's report, while the mapping uses the emulated type's outputs.
function getHostDefaults(
  hostType: proto.SubType,
  emulatedType: proto.SubType,
  makeInput: (output: proto.IOutput, analog: boolean) => proto.IInput
): proto.IMapping[] {
  if (isTablet(emulatedType)) {
    if (hostType === proto.SubType.Gamepad) {
      return getGamepadPenDefaults(makeInput);
    }
    if (hostType !== proto.SubType.DrawingTablet) {
      return [];
    }
    return [
      ...getGpioDefaults(hostType).map((m) => {
        const analog = m.mapping?.tabletAxis != null;
        return {
          mapping: m.mapping,
          input: makeInput(m.mapping!, analog),
          ...(analog ? { min: 0, max: 65535, center: 0 } : {}),
        };
      }),
      {
        mapping: { tabletButton: proto.TabletButtonType.Tablet_PenDetected },
        input: makeInput({ tabletButton: proto.TabletButtonType.Tablet_PenDetected }, false),
      },
      ...getTabletExtraDefaults(makeInput),
    ];
  }
  // To everything else a tablet is a gamepad: the firmware reads its pen as the left stick and right trigger,
  // and the PS3 and 360 uDraw have a gamepad's buttons too
  const layout = hostType === proto.SubType.DrawingTablet ? proto.SubType.Gamepad : hostType;
  const motion =
    hostType === proto.SubType.Gamepad
      ? motionDefaults(MOTION_AXES, makeInput)
      : hostType === proto.SubType.DrawingTablet
        ? motionDefaults(ACCEL_AXES, makeInput)
        : [];
  // Hosts read touchpads in the full axis range too, so they pass through uncalibrated
  const touch: proto.IMapping[] =
    hostType === proto.SubType.Gamepad
      ? [
          ...TOUCH_AXES.map((gamepadAxis) => ({
            mapping: { gamepadAxis },
            input: makeInput({ gamepadAxis }, true),
            min: 0,
            max: 65535,
            center: 32767,
          })),
          ...TOUCH_BUTTONS.map((gamepadButton) => ({
            mapping: { gamepadButton },
            input: makeInput({ gamepadButton }, false),
          })),
        ]
      : [];
  return getGpioDefaults(layout)
    .flatMap((m) => {
      const mapping = convertHostOutput(m.mapping!, layout, emulatedType);
      if (!mapping) {
        return [];
      }
      if (m.input?.gpio?.analog) {
        return [
          {
            mapping,
            input: makeInput(m.mapping!, true),
            min: m.min ?? 0,
            max: m.max ?? 65535,
            center: m.center ?? 0,
            debounce: m.debounce,
          },
        ];
      }
      return [{ mapping, input: makeInput(m.mapping!, false) }];
    })
    .concat(motion, touch);
}

// USB devices whose MIDI a MIDI profile can pass straight through
const MIDI_PASSTHROUGH_HOST_TYPES = [
  proto.SubType.Midi,
  proto.SubType.ProKeys,
  proto.SubType.ProGuitarMustang,
  proto.SubType.ProGuitarSquier,
];

export function getUsbHostDefaults(
  subType: proto.SubType,
  deviceId = 0,
  emulatedType: proto.SubType = subType
): proto.IMapping[] {
  // A keyboard sends its own keys, and keys mapped on their own later are left to those mappings.
  // There's nothing sensible to map a keyboard to on anything else
  if (subType === proto.SubType.KeyboardMouse) {
    return emulatedType === proto.SubType.KeyboardMouse
      ? [
          {
            mapping: { keyboardPassthrough: true },
            input: { usbButton: { deviceid: deviceId, button: { keyboardPassthrough: true } } },
          },
        ]
      : [];
  }
  // A microphone's audio is passed straight through, it has nothing to map
  if (subType === proto.SubType.Microphone || emulatedType === proto.SubType.Microphone) {
    return [];
  }
  if (isToyPortal(subType) || isToyPortal(emulatedType)) {
    return [];
  }
  // A USB MIDI device, or a Pro instrument, which plays what its own MIDI out would
  if (emulatedType === proto.SubType.Midi && MIDI_PASSTHROUGH_HOST_TYPES.includes(subType)) {
    return [midiPassthroughMapping(deviceId, proto.MidiInputSourceType.MidiInputSourceType_USB)];
  }
  return getHostDefaults(subType, emulatedType, (output, analog) =>
    analog
      ? { usbAxis: { deviceid: deviceId, axis: output } }
      : { usbButton: { deviceid: deviceId, button: output } }
  );
}

export function getBluetoothDefaults(
  subType: proto.SubType,
  deviceId = 0,
  emulatedType: proto.SubType = subType
): proto.IMapping[] {
  // Keyboards are only read over USB
  if (subType === proto.SubType.KeyboardMouse) {
    return [];
  }
  if (subType === proto.SubType.Midi && emulatedType === proto.SubType.Midi) {
    return [
      midiPassthroughMapping(deviceId, proto.MidiInputSourceType.MidiInputSourceType_Bluetooth),
    ];
  }
  if (isToyPortal(subType) || isToyPortal(emulatedType)) {
    return [];
  }
  return getHostDefaults(subType, emulatedType, (output, analog) =>
    analog
      ? { btAxis: { deviceid: deviceId, axis: output } }
      : { btButton: { deviceid: deviceId, button: output } }
  );
}

// The type of device a USB / Bluetooth host assignment expects, falling back to the emulated
// type for assignments that don't say (any device), as that's the most likely thing plugged in.
export function getAssignmentHostType(
  assignment: proto.IProfileAssignmentInfo | undefined,
  emulatedType: proto.SubType
): proto.SubType {
  return (
    assignment?.usbType ??
    assignment?.usbDevice?.subtype ??
    assignment?.bluetoothType ??
    assignment?.bluetoothDevice?.subtype ??
    emulatedType
  );
}

// ---------------------------------------------------------------------------
// 8. Central Defaults Dispatcher
// ---------------------------------------------------------------------------
// SNES and N64 / GameCube controllers are plain gamepads, so to anything else they do what a gamepad would
function fromGamepad(subType: proto.SubType, mappings: proto.IMapping[]): proto.IMapping[] {
  if (isTablet(subType)) {
    return [];
  }
  return mappings.flatMap((m) => {
    const mapping = convertHostOutput(m.mapping, proto.SubType.Gamepad, subType);
    return mapping ? [{ ...m, mapping }] : [];
  });
}

export function getSnesDefaults(
  subType: proto.SubType,
  deviceid: number,
  deviceStatus?: DeviceStatusLike
): proto.IMapping[] {
  const S = proto.SNESButtonType;
  const G = proto.GamepadButtonType;
  const cntType = deviceStatus?.snesCntType;

  if (cntType === proto.SNESControllerType.SNESControllerMouse) {
    const mouse = subType === proto.SubType.KeyboardMouse;
    const axis = (
      input: proto.SNESAxisType,
      mapping: proto.IOutput,
      flip: boolean
    ): proto.IMapping => ({
      mapping,
      input: { snesAxis: { axis: input, deviceid } },
      min: flip ? 65535 : 0,
      max: flip ? 0 : 65535,
      // The firmware reads a still mouse as 127 of 255
      center: 127 << 8,
    });
    const button = (input: proto.SNESButtonType, mapping: proto.IOutput): proto.IMapping => ({
      mapping,
      input: { snesButton: { button: input, deviceid } },
    });
    if (mouse) {
      return [
        axis(
          proto.SNESAxisType.SNESAxisMouseX,
          { mouseAxis: proto.MouseAxisType.Mouse_MoveX },
          false
        ),
        axis(
          proto.SNESAxisType.SNESAxisMouseY,
          { mouseAxis: proto.MouseAxisType.Mouse_MoveY },
          false
        ),
        button(S.SNESButtonMouseLeft, { mouseButton: proto.MouseButtonType.Mouse_Left }),
        button(S.SNESButtonMouseRight, { mouseButton: proto.MouseButtonType.Mouse_Right }),
      ];
    }
    return fromGamepad(subType, [
      axis(
        proto.SNESAxisType.SNESAxisMouseX,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX },
        false
      ),
      // Moving the mouse up reads low, and a stick's up is high
      axis(
        proto.SNESAxisType.SNESAxisMouseY,
        { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickY },
        true
      ),
      button(S.SNESButtonMouseLeft, { gamepadButton: G.Gamepad_A }),
      button(S.SNESButtonMouseRight, { gamepadButton: G.Gamepad_B }),
    ]);
  }

  // By legend, the same as a Wii Classic Controller. A NES pad only has the first set.
  const buttons: [proto.SNESButtonType, proto.GamepadButtonType][] = [
    [S.SNESButtonA, G.Gamepad_A],
    [S.SNESButtonB, G.Gamepad_B],
    [S.SNESButtonDpadUp, G.Gamepad_DpadUp],
    [S.SNESButtonDpadDown, G.Gamepad_DpadDown],
    [S.SNESButtonDpadLeft, G.Gamepad_DpadLeft],
    [S.SNESButtonDpadRight, G.Gamepad_DpadRight],
    [S.SNESButtonSelect, G.Gamepad_Back],
    [S.SNESButtonStart, G.Gamepad_Start],
  ];
  if (cntType !== proto.SNESControllerType.SNESControllerNES) {
    buttons.push(
      [S.SNESButtonX, G.Gamepad_X],
      [S.SNESButtonY, G.Gamepad_Y],
      [S.SNESButtonL, G.Gamepad_LeftShoulder],
      [S.SNESButtonR, G.Gamepad_RightShoulder]
    );
  }
  return fromGamepad(
    subType,
    buttons.map(([button, gamepadButton]) => ({
      mapping: { gamepadButton },
      input: { snesButton: { button, deviceid } },
    }))
  );
}

// How far the sticks travel either side of their centre, out of 128. An N64 stick stops around 80, and the
// GameCube's is the range the firmware starts from for USB GameCube adapters. Its triggers use the same one.
const N64_RANGE = 80;
const GAMECUBE_RANGE = 88;

export function getJoybusDefaults(
  subType: proto.SubType,
  deviceid: number,
  deviceStatus?: DeviceStatusLike
): proto.IMapping[] {
  const J = proto.JoybusButtonType;
  const A = proto.JoybusAxisType;
  const G = proto.GamepadButtonType;
  const X = proto.GamepadAxisType;
  const n64 = deviceStatus?.joybusCntType === proto.JoybusControllerType.JoybusControllerN64;

  const axis = (
    input: proto.JoybusAxisType,
    gamepadAxis: proto.GamepadAxisType,
    range: number,
    center = 128 << 8
  ): proto.IMapping => ({
    mapping: { gamepadAxis },
    input: { joybusAxis: { axis: input, deviceid } },
    min: (128 - range) << 8,
    max: Math.min((128 + range) << 8, 65535),
    center,
  });
  const button = (
    input: proto.JoybusButtonType,
    gamepadButton: proto.GamepadButtonType
  ): proto.IMapping => ({
    mapping: { gamepadButton },
    input: { joybusButton: { button: input, deviceid } },
  });
  // A button pressing a trigger all the way
  const triggerButton = (
    input: proto.JoybusButtonType,
    gamepadAxis: proto.GamepadAxisType
  ): proto.IMapping => ({
    mapping: { gamepadAxis },
    input: { joybusButton: { button: input, deviceid } },
    min: 0,
    max: 65535,
  });

  const stickRange = n64 ? N64_RANGE : GAMECUBE_RANGE;
  const common = [
    axis(A.JoybusAxisStickX, X.Gamepad_LeftStickX, stickRange),
    axis(A.JoybusAxisStickY, X.Gamepad_LeftStickY, stickRange),
    button(J.JoybusButtonA, G.Gamepad_A),
    button(J.JoybusButtonB, G.Gamepad_B),
    button(J.JoybusButtonStart, G.Gamepad_Start),
    button(J.JoybusButtonDpadUp, G.Gamepad_DpadUp),
    button(J.JoybusButtonDpadDown, G.Gamepad_DpadDown),
    button(J.JoybusButtonDpadLeft, G.Gamepad_DpadLeft),
    button(J.JoybusButtonDpadRight, G.Gamepad_DpadRight),
  ];
  if (n64) {
    return fromGamepad(subType, [
      ...common,
      // The firmware reads the C buttons as a stick too, pushed all the way
      axis(A.JoybusAxisCStickX, X.Gamepad_RightStickX, 128),
      axis(A.JoybusAxisCStickY, X.Gamepad_RightStickY, 128),
      button(J.JoybusButtonL, G.Gamepad_LeftShoulder),
      button(J.JoybusButtonR, G.Gamepad_RightShoulder),
      triggerButton(J.JoybusButtonZ, X.Gamepad_LeftTrigger),
    ]);
  }
  return fromGamepad(subType, [
    ...common,
    axis(A.JoybusAxisCStickX, X.Gamepad_RightStickX, GAMECUBE_RANGE),
    axis(A.JoybusAxisCStickY, X.Gamepad_RightStickY, GAMECUBE_RANGE),
    button(J.JoybusButtonX, G.Gamepad_X),
    button(J.JoybusButtonY, G.Gamepad_Y),
    // Above R, as the firmware has it for USB GameCube adapters
    button(J.JoybusButtonZ, G.Gamepad_RightShoulder),
    axis(A.JoybusAxisLeftTrigger, X.Gamepad_LeftTrigger, GAMECUBE_RANGE, 0),
    axis(A.JoybusAxisRightTrigger, X.Gamepad_RightTrigger, GAMECUBE_RANGE, 0),
    // The click at the end of a trigger is all the way in, whatever the analog part says. These come after
    // it, as the last mapping that's pressed wins.
    triggerButton(J.JoybusButtonL, X.Gamepad_LeftTrigger),
    triggerButton(J.JoybusButtonR, X.Gamepad_RightTrigger),
  ]);
}

export function getDefaultMappings(
  deviceType: string,
  subType: proto.SubType,
  deviceId = 0,
  deviceStatus?: DeviceStatusLike,
  // the type of the USB / Bluetooth host device, when it isn't the type being emulated
  hostType: proto.SubType = subType
): proto.IMapping[] {
  switch (deviceType) {
    case 'wii':
      return getWiiDefaults(subType, deviceId, deviceStatus);
    case 'psx':
      return getPs2Defaults(subType, deviceId, deviceStatus);
    case 'snes':
      return getSnesDefaults(subType, deviceId, deviceStatus);
    case 'joybus':
      return getJoybusDefaults(subType, deviceId, deviceStatus);
    case 'crkdNeck':
      return getCrkdNeckDefaults(subType, deviceId);
    case 'crkdDrum':
      return getCrkdDrumDefaults(subType, deviceId);
    case 'gh5Neck':
      return getGh5NeckDefaults(subType, deviceId);
    case 'crazyGuitarNeck':
      return getCrazyGuitarNeckDefaults(subType, deviceId);
    case 'djhTurntable':
      return getDjhPlatterDefaults(subType, deviceId, deviceStatus);
    case 'protarNeck':
      return getProtarNeckDefaults(subType, deviceId);
    case 'midiSerial':
    case 'bhDrum':
    case 'worldTourDrum':
      return getMidiDrumDefaults(subType, deviceId);
    case 'usbHost':
      return getUsbHostDefaults(hostType, deviceId, subType);
    case 'bt':
      return getBluetoothDefaults(hostType, deviceId, subType);
    case 'gpio':
    default:
      return getGpioDefaults(subType);
  }
}

// ---------------------------------------------------------------------------
// 9. Derived Metadata & Helpers for Input Mapping
// ---------------------------------------------------------------------------

export const USB_HOST_SUBTYPES: proto.SubType[] = [
  proto.SubType.Gamepad,
  proto.SubType.GuitarHeroGuitar,
  proto.SubType.RockBandGuitar,
  proto.SubType.GuitarHeroDrums,
  proto.SubType.RockBandDrums,
  proto.SubType.LiveGuitar,
  proto.SubType.DjHeroTurntable,
  proto.SubType.ProGuitarMustang,
  proto.SubType.ProGuitarSquier,
  proto.SubType.ProKeys,
  proto.SubType.Dancepad,
  proto.SubType.Taiko,
  proto.SubType.Wheel,
  proto.SubType.DrawingTablet,
  proto.SubType.KeyboardMouse,
  proto.SubType.Microphone,
  proto.SubType.Skylanders,
  proto.SubType.DisneyInfinity,
  proto.SubType.LegoDimensions,
];

// Skylanders is the only portal that came in a Bluetooth version
export const BLUETOOTH_HOST_SUBTYPES: proto.SubType[] = USB_HOST_SUBTYPES.filter(
  (type) => type !== proto.SubType.DisneyInfinity && type !== proto.SubType.LegoDimensions
);

export const USB_HOST_INPUT_SUBTYPES: proto.SubType[] = [
  proto.SubType.Gamepad,
  proto.SubType.GuitarHeroGuitar,
  proto.SubType.RockBandGuitar,
  proto.SubType.GuitarHeroDrums,
  proto.SubType.RockBandDrums,
  proto.SubType.LiveGuitar,
  proto.SubType.DjHeroTurntable,
  proto.SubType.ProGuitarMustang,
  proto.SubType.ProGuitarSquier,
  proto.SubType.ProKeys,
  proto.SubType.Dancepad,
  proto.SubType.Taiko,
  proto.SubType.Wheel,
  proto.SubType.DrawingTablet,
  proto.SubType.KeyboardMouse,
  proto.SubType.Midi,
];

const SUBTYPE_OUTPUT_KEYS: Partial<Record<keyof proto.IOutput, proto.SubType>> = (() => {
  const map: Partial<Record<keyof proto.IOutput, proto.SubType>> = {
    keycode: proto.SubType.KeyboardMouse,
    keyboardPassthrough: proto.SubType.KeyboardMouse,
    // No defaults use a single key, so it is never picked up below
    proKeySingle: proto.SubType.ProKeys,
  };
  const specificSubTypes = [
    proto.SubType.GuitarHeroGuitar,
    proto.SubType.RockBandGuitar,
    proto.SubType.GuitarHeroDrums,
    proto.SubType.RockBandDrums,
    proto.SubType.LiveGuitar,
    proto.SubType.DjHeroTurntable,
    proto.SubType.ProGuitarMustang,
    proto.SubType.ProKeys,
    proto.SubType.KeyboardMania,
    proto.SubType.Wheel,
    proto.SubType.DrawingTablet,
  ];
  for (const st of specificSubTypes) {
    for (const m of getGpioDefaults(st)) {
      if (m.mapping) {
        for (const k of Object.keys(m.mapping) as (keyof proto.IOutput)[]) {
          if (k !== 'gamepadButton' && k !== 'gamepadAxis' && !map[k]) {
            map[k] = st;
          }
        }
      }
    }
  }
  return map;
})();

export function getOutputSubType(output?: proto.IOutput | null): proto.SubType | undefined {
  if (!output) {
    return undefined;
  }
  for (const [key, val] of Object.entries(output)) {
    if (val != null) {
      const match = SUBTYPE_OUTPUT_KEYS[key as keyof proto.IOutput];
      if (match != null) {
        return match;
      }
    }
  }
  if (output.gamepadButton != null || output.gamepadAxis != null) {
    return proto.SubType.Gamepad;
  }
  return undefined;
}

export function getDefaultUsbOutput(
  subType: proto.SubType,
  isAxis: boolean
): { isAnalog: boolean; output: proto.IOutput } {
  if (subType === proto.SubType.KeyboardMouse) {
    return isAxis
      ? { isAnalog: true, output: { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX } }
      : { isAnalog: false, output: { keycode: 4 } };
  }
  const defaults = getUsbHostDefaults(subType);
  const match = defaults.find((m) =>
    isAxis ? m.input?.usbAxis != null : m.input?.usbButton != null
  );
  if (match) {
    return {
      isAnalog: isAxis,
      output: isAxis ? (match.input?.usbAxis?.axis ?? {}) : (match.input?.usbButton?.button ?? {}),
    };
  }
  return isAxis
    ? { isAnalog: true, output: { gamepadAxis: proto.GamepadAxisType.Gamepad_LeftStickX } }
    : { isAnalog: false, output: { gamepadButton: proto.GamepadButtonType.Gamepad_A } };
}
