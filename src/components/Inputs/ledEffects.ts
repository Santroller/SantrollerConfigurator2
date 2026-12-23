import { TFunction } from 'i18next';
import { proto } from '@/components/SettingsContext/config';

// The quadrants of an Xbox 360 RF module's ring, in the order the firmware numbers its LEDs
const RF_QUADRANTS = ['top_left', 'top_right', 'bottom_left', 'bottom_right'];

// An Xbox 360 RF module's LED by number: 0 - 3 are green and 4 - 7 red, each in RF_QUADRANTS order. A slim
// module has no red quadrants, its 4 is the power LED lit red.
export function xbox360RfLedName(led: number, t: TFunction, slim: boolean): string {
  if (slim && led >= 4) {
    return t('xbox360Rf.led.power_red');
  }
  return t(led < 4 ? 'xbox360Rf.led.green' : 'xbox360Rf.led.red', {
    quadrant: t(`xbox360Rf.led.${RF_QUADRANTS[led % 4]}`),
  });
}

// The GPIO LED group an LED is from, undefined for other LEDs or when the group is missing. devices is
// the config's devices.
export function ledGroup(
  device: proto.ILedDevice,
  devices: proto.IDevice[] = []
): proto.IGpioLedGroupDevice | undefined {
  return findLedGroup(device, devices)?.group;
}

// The GPIO group an LED mapping drives, and the secondary pico it's set up on (undefined for this one's)
export function findLedGroup(
  device: proto.ILedDevice,
  devices: proto.IDevice[] = []
): { group: proto.IGpioLedGroupDevice; peripheralId?: number } | undefined {
  const id = device.gpioGroup?.deviceId;
  if (id == null) {
    return undefined;
  }
  for (const d of devices) {
    if (d.deviceid === id && d.gpioLedGroup) {
      return { group: d.gpioLedGroup };
    }
    const sub = d.peripheral?.devices?.find((s) => s.deviceid === id);
    if (sub?.gpioLedGroup) {
      return { group: sub.gpioLedGroup, peripheralId: d.deviceid };
    }
  }
  return undefined;
}

// How many LEDs a device with several of them has, which LED mappings and labels pick from by number. 0
// for devices that aren't picked from that way.
export function deviceLedCount(device: proto.IDevice | undefined): number {
  return (
    device?.ws2812?.count ||
    device?.apa102?.count ||
    device?.stp16cpc?.count ||
    device?.gpioLedGroup?.pins?.length ||
    // The slim module only has the green quadrants, and its power LED can be lit red
    (device?.xbox360Rf
      ? device.xbox360Rf.type === proto.Xbox360RfModuleType.Xbox360RfSlim
        ? 5
        : 8
      : 0) ||
    0
  );
}

// The effects an LED device can show: only RGB LEDs have a colour to cycle, and only dimmable ones can
// breathe. LEDs that are only on or off, and display elements, can still blink. devices is the config's
// devices, which say whether a GPIO LED group is dimmable.
export function supportedLedEffects(
  device: proto.ILedDevice,
  devices: proto.IDevice[] = []
): proto.LedEffectType[] {
  if (device.rgb) {
    return [
      proto.LedEffectType.EffectBreathing,
      proto.LedEffectType.EffectBlink,
      proto.LedEffectType.EffectRainbow,
    ];
  }
  if (
    device.dmx ||
    device.gpio?.analog ||
    device.peripheral?.analog ||
    ledGroup(device, devices)?.analog
  ) {
    return [proto.LedEffectType.EffectBreathing, proto.LedEffectType.EffectBlink];
  }
  if (
    device.gpio ||
    device.gpioGroup ||
    device.stp16 ||
    device.xbox360Rf ||
    device.vtechExpander ||
    device.mpr121 ||
    device.peripheral ||
    device.display
  ) {
    return [proto.LedEffectType.EffectBlink];
  }
  return [];
}

// Devices with more than one LED, which a player LED mapping can show the whole player number on
export function hasSeveralLeds(device: proto.ILedDevice): boolean {
  return !!(
    device.rgb ||
    device.stp16 ||
    device.xbox360Rf ||
    device.vtechExpander ||
    device.gpioGroup
  );
}

// Drops what the LED's device can't show, eg an effect or player LED style after switching an RGB LED
// to a GPIO pin
export function withSupportedOptions(led: proto.ILed, devices: proto.IDevice[] = []): proto.ILed {
  let next = led;
  if (next.effect && !supportedLedEffects(next.device, devices).includes(next.effect.type)) {
    const { effect: _, ...rest } = next;
    next = rest as proto.ILed;
  }
  const player = next.mapping.playerMapping;
  if (player?.style != null && !hasSeveralLeds(next.device)) {
    const { style: _, ...rest } = player;
    next = { ...next, mapping: { playerMapping: rest as proto.IPlayerLedMapping } };
  }
  return next;
}
