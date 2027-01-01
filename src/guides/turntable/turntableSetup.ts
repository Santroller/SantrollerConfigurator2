import { proto } from '@/components/SettingsContext/config';
import { ConfigState, useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { ensureDeviceToEmulate } from '../adapters/adapterLiveStatus';
import { PinMappingTarget } from '../guitar/guitarMappingUtils';
import {
  guidePin,
  labelPin,
  outputName,
  releaseSingleInputs,
  singleInputFor,
  singleInputIds,
  wiredGpio,
} from '../wiredInputs';

// The platters talk to the base over I2C, so both share I2C1 on GP18 (SDA) / GP19 (SCL). Each
// platter answers on its own address (left 0x0E, right 0x0D), picked by the device's left flag.
export const PLATTER_SDA = 18;
export const PLATTER_SCL = 19;

export interface BasePin {
  key: string;
  pin: number;
  physicalPin: number;
  analog: boolean;
  output: proto.IOutput;
}

// Base controls wired straight to the Pico, avoiding the platter I2C pins
export const BASE_PINOUT: BasePin[] = [
  {
    key: 'crossfader',
    pin: 26,
    physicalPin: 31,
    analog: true,
    output: { djhAxis: proto.DJHTurntableAxisType.DJHTurntable_Crossfader },
  },
  {
    key: 'effectsDial',
    pin: 27,
    physicalPin: 32,
    analog: true,
    output: { djhAxis: proto.DJHTurntableAxisType.DJHTurntable_EffectsKnob },
  },
  {
    key: 'euphoria',
    pin: 2,
    physicalPin: 4,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_Y },
  },
  {
    key: 'start',
    pin: 3,
    physicalPin: 5,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_Start },
  },
  {
    key: 'select',
    pin: 4,
    physicalPin: 6,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_Back },
  },
  {
    key: 'guide',
    pin: 5,
    physicalPin: 7,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_Guide },
  },
  {
    key: 'dpadUp',
    pin: 6,
    physicalPin: 9,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp },
  },
  {
    key: 'dpadDown',
    pin: 7,
    physicalPin: 10,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown },
  },
  {
    key: 'dpadLeft',
    pin: 8,
    physicalPin: 11,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft },
  },
  {
    key: 'dpadRight',
    pin: 9,
    physicalPin: 12,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight },
  },
];

/** The base control as a pin picker target, so its pin can be changed on the wiring step */
export function baseTarget(base: BasePin): PinMappingTarget {
  const [type, id] = Object.entries(base.output)[0];
  return { name: base.key, type: type as PinMappingTarget['type'], id: id as number };
}

function sameOutput(a: proto.IOutput | null | undefined, b: proto.IOutput) {
  const [key, value] = Object.entries(b)[0];
  return a?.[key as keyof proto.IOutput] === value;
}

export function findPlatter(state: ConfigState, left: boolean) {
  return Object.values(state.deviceStatus).find(
    (d) => d.device.djhTurntable != null && (d.device.djhTurntable.left ?? true) === left
  );
}

/**
 * Adds a platter on I2C1 (GP18 / GP19) and loads its default mappings (velocity and the three
 * buttons), switching the profile to a DJ Hero turntable first as the defaults are turntable only.
 */
export function addPlatter(left: boolean) {
  const store = useConfigStore.getState();
  if (findPlatter(store, left)) {
    return;
  }
  ensureDeviceToEmulate([proto.SubType.DjHeroTurntable], proto.SubType.DjHeroTurntable);
  // The platters share one I2C bus, so a second one goes on the first one's pins
  const other = findPlatter(store, !left)?.device.djhTurntable?.i2c;
  const id = store.addDevice('djhTurntable', undefined, (device) => {
    const djh = device.djhTurntable!;
    djh.i2c = other
      ? { ...djh.i2c, ...other }
      : { ...djh.i2c, sda: PLATTER_SDA, scl: PLATTER_SCL, block: 1 };
    djh.left = left;
  });
  const status = useConfigStore.getState().deviceStatus[id];
  if (status) {
    useConfigStore.getState().loadDefaults(status);
  }
}

function isBaseMapping(
  state: Pick<ConfigState, 'deviceStatus'>,
  mapping: proto.IMapping,
  base: BasePin
) {
  return wiredGpio(state, mapping.input) != null && sameOutput(mapping.mapping, base.output);
}

export function isBasePinoutApplied(state: ConfigState) {
  const mappings = state.config.profiles?.[state.currentProfile]?.mappings ?? [];
  return BASE_PINOUT.every((base) =>
    mappings.some(
      (m) => isBaseMapping(state, m, base) && wiredGpio(state, m.input)?.pin === base.pin
    )
  );
}

/**
 * Maps the base controls to the suggested GPIO pins, reusing any existing GPIO mapping for the
 * same control (eg an unassigned one from the profile defaults) so nothing is duplicated.
 */
export function applyBasePinout() {
  ensureDeviceToEmulate([proto.SubType.DjHeroTurntable], proto.SubType.DjHeroTurntable);
  const store = useConfigStore.getState();
  const idx = store.currentProfile;
  const profile = store.config.profiles?.[idx];
  if (!profile) {
    return;
  }
  const mappings = [...(profile.mappings ?? [])];
  const replaced: number[] = [];
  const labels: { base: BasePin; from: number }[] = [];
  for (const base of BASE_PINOUT) {
    const existing = mappings.findIndex((m) => isBaseMapping(store, m, base));
    const current = existing === -1 ? undefined : mappings[existing].input;
    labels.push({ base, from: wiredGpio(store, current)?.pin ?? -1 });
    replaced.push(...singleInputIds(current));
    const mapping: proto.IMapping = {
      mapping: base.output,
      // On the pin's single input device
      input: singleInputFor(guidePin(base.pin, base.analog), current),
      // Both pots rest in the middle of their travel
      ...(base.analog ? { min: 0, max: 65535, center: 32767 } : {}),
    };
    if (existing === -1) {
      mappings.push(mapping);
    } else {
      // Wiring a disabled input up turns it back on
      mappings[existing] = { ...mappings[existing], ...mapping, disabled: undefined };
    }
  }
  store.updateProfile({ ...profile, mappings }, idx);
  releaseSingleInputs(replaced);
  labels.forEach(({ base, from }) =>
    labelPin(base.pin, outputName(base.output, proto.SubType.DjHeroTurntable), from)
  );
}
