import { proto } from '@/components/SettingsContext/config';
import { ConfigState, useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { ensureDriver, findDriver, GuideDriver } from '../guideConfig';

export type LedChipType = 'ws2812' | 'apa102';

const STORAGE_KEY = 'santroller_led_chip_type';

// WS2812 is driven by PIO, so any pin works; GP16 is clear of every other guide's pins
export const WS2812_DATA_PIN = 16;
// APA102 needs hardware SPI (SCK + TX on the same block). Every SPI pair on a Pico overlaps
// another guide: SPI1 10/11, 14/15 and 26/27 are guitar frets / whammy / pickup, SPI0 2/3 and 6/7
// are USB host, RF and frets. SPI0 SCK GP18 / TX GP19 only clashes with the optional GH5 neck /
// Wii I2C bus, so it is the least conflicting choice.
export const APA102_SPI_BLOCK = 0;
export const APA102_SCK_PIN = 18;
export const APA102_MOSI_PIN = 19;
export const DEFAULT_LED_COUNT = 5;

// config.devices is only rebuilt on connect, so live devices are read from deviceStatus
export function findLedDevice(state: ConfigState): proto.IDevice | undefined {
  return Object.values(state.deviceStatus).find(
    (d) => d.device.ws2812 != null || d.device.apa102 != null
  )?.device;
}

export function getLedChipType(state?: ConfigState): LedChipType {
  // A configured LED device wins over the type picked in a previous session
  const device = findLedDevice(state ?? useConfigStore.getState());
  if (device) {
    return device.apa102 ? 'apa102' : 'ws2812';
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'ws2812' || saved === 'apa102') {
      return saved;
    }
  } catch {
    // Ignore storage issues
  }
  return 'ws2812';
}

export function setLedChipType(type: LedChipType): void {
  try {
    localStorage.setItem(STORAGE_KEY, type);
  } catch {
    // Ignore storage issues
  }
}

const picked = (pin: number | null | undefined, guide: number) =>
  pin != null && pin >= 0 ? pin : guide;

// The LEDs' pins once they're set up, or the ones they're added with
export function ledPins(device: proto.IDevice | undefined) {
  return {
    data: picked(device?.ws2812?.pin, WS2812_DATA_PIN),
    sck: picked(device?.apa102?.spi?.sck, APA102_SCK_PIN),
    mosi: picked(device?.apa102?.spi?.mosi, APA102_MOSI_PIN),
  };
}

const LED_DRIVERS: Record<LedChipType, GuideDriver> = {
  ws2812: {
    kind: 'ws2812',
    pins: ({ ws2812 }) => [ws2812?.pin],
    wire: (device) => {
      device.ws2812!.pin = WS2812_DATA_PIN;
      // WS2812B take colours in GRB order
      device.ws2812!.type = proto.WS2812Type.Ws2812Grb;
    },
  },
  apa102: {
    kind: 'apa102',
    pins: ({ apa102 }) => [apa102?.spi?.sck, apa102?.spi?.mosi],
    wire: (device) => {
      device.apa102!.spi = {
        ...device.apa102!.spi!,
        block: APA102_SPI_BLOCK,
        sck: APA102_SCK_PIN,
        mosi: APA102_MOSI_PIN,
      };
      // APA102 / SK9822 take colours in BGR order
      device.apa102!.type = proto.APA102Type.Apa102Bgr;
    },
  },
};

export function isLedConfigured(state: ConfigState) {
  return Object.values(LED_DRIVERS).some((driver) => findDriver(state, driver) !== undefined);
}

export function addLedDevice(type: LedChipType, count: number): string {
  const driver = LED_DRIVERS[type];
  return ensureDriver({
    ...driver,
    wire: (device) => {
      driver.wire(device);
      device[type]!.count = count;
    },
  });
}
