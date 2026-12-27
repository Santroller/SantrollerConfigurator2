import { proto } from '@/components/SettingsContext/config';
import {
  buildConfigUf2,
  buildUf2FromConfig,
  ConfigUf2Input,
} from '@/components/SettingsContext/SettingsContext';
import { I2CGroups } from '@/devices/pico/pins';

// What a secondary Pico is flashed with: the I2C pins it listens on, and the pin that picks its
// address (0x75 left unconnected, 0x76 tied to GND)
export interface PeripheralBootPins {
  sda: number;
  scl: number;
  // Negative for no ID pin, which always answers on 0x75
  idPin: number;
  // Which chip's firmware to flash. Unset follows the main Pico, as a Pico 2 silently ignores a Pico 1
  // UF2 (and the other way round) and keeps running what it had
  pico2?: boolean;
}

export const DEFAULT_PERIPHERAL_BOOT: PeripheralBootPins = {
  sda: 0,
  scl: 1,
  idPin: -1,
};

/** Whether the connected main Pico (its reported board type) is a Pico 2 */
export function mainIsPico2(type: string | undefined): boolean {
  return !!type?.startsWith('pico2');
}

/** Whether SDA and SCL are both on the same I2C block, which the secondary needs to listen at all */
export function peripheralBootValid({ sda, scl, idPin }: PeripheralBootPins): boolean {
  const sdaBlock = I2CGroups[sda];
  return (
    sdaBlock !== undefined &&
    sdaBlock === I2CGroups[scl] &&
    sda % 2 === 0 &&
    (idPin < 0 || (idPin !== sda && idPin !== scl))
  );
}

// The config a secondary Pico is flashed with: only the pins it listens on
function peripheralConfig({ sda, scl, idPin }: PeripheralBootPins): ConfigUf2Input {
  const config = proto.Config.create({
    peripheralBoot: {
      i2c: {
        block: parseInt(I2CGroups[sda], 10),
        sda,
        scl,
        clock: 400000,
      },
      idPin,
    },
  });
  const aux = proto.AuxConfigBlock.create({});
  const configBuf = proto.Config.encode(config).finish();
  const auxBuf = proto.AuxConfigBlock.encode(aux).finish();
  const buffer = new Uint8Array(configBuf.length + auxBuf.length);
  buffer.set(configBuf);
  buffer.set(auxBuf, configBuf.length);
  return { buffer, mainLen: configBuf.length, auxLen: auxBuf.length };
}

/** Downloads the UF2 that turns a Pico into a secondary Pico, set up from its boot pins */
export async function downloadPeripheralUf2(pins: PeripheralBootPins & { pico2: boolean }) {
  await buildUf2FromConfig(pins.pico2, peripheralConfig(pins));
}

/** The UF2 that turns a Pico into a secondary Pico, for flashing it directly */
export function buildPeripheralUf2(pins: PeripheralBootPins & { pico2: boolean }) {
  return buildConfigUf2(pins.pico2, peripheralConfig(pins));
}
