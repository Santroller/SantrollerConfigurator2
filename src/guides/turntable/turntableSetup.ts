import { proto } from '@/components/SettingsContext/config';
import { ConfigState, useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { ensureDeviceToEmulate } from '../adapters/adapterLiveStatus';
import { PinMappingTarget } from '../guitar/guitarMappingUtils';

// The platters talk to the base over I2C, so both share I2C1 on GP18 (SDA) / GP19 (SCL). Each
// platter answers on its own address (left 0x0E, right 0x0D), picked by the device's left flag.
export const PLATTER_SDA = 18;
export const PLATTER_SCL = 19;

export interface BasePin {
  key: string;
  pin: number;
  analog: boolean;
  output: proto.IOutput;
}

// Base controls wired straight to the Pico, avoiding the platter I2C pins
export const BASE_PINOUT: BasePin[] = [
  {
    key: 'crossfader',
    pin: 26,
    analog: true,
    output: { djhAxis: proto.DJHTurntableAxisType.DJHTurntable_Crossfader },
  },
  {
    key: 'effectsDial',
    pin: 27,
    analog: true,
    output: { djhAxis: proto.DJHTurntableAxisType.DJHTurntable_EffectsKnob },
  },
  {
    key: 'euphoria',
    pin: 2,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_Y },
  },
  {
    key: 'start',
    pin: 3,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_Start },
  },
  {
    key: 'select',
    pin: 4,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_Back },
  },
  {
    key: 'guide',
    pin: 5,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_Guide },
  },
  {
    key: 'dpadUp',
    pin: 6,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_DpadUp },
  },
  {
    key: 'dpadDown',
    pin: 7,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_DpadDown },
  },
  {
    key: 'dpadLeft',
    pin: 8,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_DpadLeft },
  },
  {
    key: 'dpadRight',
    pin: 9,
    analog: false,
    output: { gamepadButton: proto.GamepadButtonType.Gamepad_DpadRight },
  },
];

/** The base control as a pin picker target, so its pin can be changed on the base's step */
export function baseTarget(base: Pick<BasePin, 'key' | 'output'>): PinMappingTarget {
  const [type, id] = Object.entries(base.output)[0];
  return { name: base.key, type: type as PinMappingTarget['type'], id: id as number };
}

export function findPlatter(state: ConfigState, left: boolean) {
  return Object.values(state.deviceStatus).find(
    (d) => d.device.djhTurntable != null && (d.device.djhTurntable.left ?? true) === left
  );
}

export function isTurntableProfile(state: ConfigState) {
  return (
    state.config.profiles?.[state.currentProfile]?.opts?.deviceToEmulate ===
    proto.SubType.DjHeroTurntable
  );
}

export function makeTurntableProfile() {
  ensureDeviceToEmulate([proto.SubType.DjHeroTurntable], proto.SubType.DjHeroTurntable);
}

const picked = (pin: number | null | undefined, guide: number) =>
  pin != null && pin >= 0 ? pin : guide;

// The platters' pins once one is on, or the ones they're added with
export function platterPins(i2c: proto.II2CDevice | null | undefined) {
  return { sda: picked(i2c?.sda, PLATTER_SDA), scl: picked(i2c?.scl, PLATTER_SCL) };
}

const hasPins = (device: proto.IDevice) =>
  (device.djhTurntable?.i2c?.sda ?? -1) >= 0 && (device.djhTurntable?.i2c?.scl ?? -1) >= 0;

const isMapped = (state: ConfigState, id: string) =>
  (state.config.profiles?.[state.currentProfile]?.mappings ?? []).some(
    (m) => m.input?.djhPlatter?.deviceid === Number(id)
  );

// Whether a platter is on, with its pins, and the profile reads it
export function isPlatterConfigured(state: ConfigState, left: boolean) {
  const platter = findPlatter(state, left);
  return platter != null && hasPins(platter.device) && isMapped(state, platter.id);
}

/**
 * Turns a platter on, on I2C1 (GP18 / GP19), and loads its default mappings (velocity and the three
 * buttons), switching the profile to a DJ Hero turntable first as the defaults are turntable only.
 * One that's already there keeps its pins if it has them.
 */
export function addPlatter(left: boolean) {
  makeTurntableProfile();
  const store = useConfigStore.getState();
  const existing = findPlatter(store, left);
  // The platters share one I2C bus, so a second one goes on the first one's pins
  const other = findPlatter(store, !left)?.device;
  const wire = (device: proto.IDevice) => {
    const djh = device.djhTurntable!;
    djh.i2c =
      other && hasPins(other)
        ? { ...djh.i2c, ...other.djhTurntable!.i2c }
        : { ...djh.i2c, sda: PLATTER_SDA, scl: PLATTER_SCL, block: 1 };
    djh.left = left;
  };
  let id = existing?.id;
  if (!existing) {
    id = store.addDevice('djhTurntable', undefined, wire);
  } else if (!hasPins(existing.device)) {
    const device = structuredClone(existing.device);
    wire(device);
    store.updateDevice(device, existing.id);
  }
  const added = useConfigStore.getState();
  const status = added.deviceStatus[id!];
  if (status && !isMapped(added, id!)) {
    added.loadDefaults(status);
  }
}
