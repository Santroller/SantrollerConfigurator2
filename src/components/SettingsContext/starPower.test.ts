import { describe, expect, it } from 'vitest';
import { proto } from './config.js';
import { migrateSelectToDpadLeft } from './starPower';

const GB = proto.GamepadButtonType;
const configWith = (deviceToEmulate: proto.SubType, selectToDpadLeft?: boolean) =>
  ({
    profiles: [
      {
        opts: { deviceToEmulate, selectToDpadLeft },
        mappings: [
          { mapping: { gamepadButton: GB.Gamepad_Back }, input: {} },
          { mapping: { gamepadButton: GB.Gamepad_Start }, input: {} },
        ],
      },
    ],
  }) as proto.IConfig;
const outputs = (config: proto.IConfig) =>
  config.profiles![0].mappings!.map((m) => m.mapping!.gamepadButton);

describe('migrateSelectToDpadLeft', () => {
  it('turns select into star power when the option was on', () => {
    const config = configWith(proto.SubType.RockBandGuitar, true);
    expect(migrateSelectToDpadLeft(config)).toBe(true);
    expect(outputs(config)).toEqual([GB.Gamepad_StarPower, GB.Gamepad_Start]);
    expect(config.profiles![0].opts!.selectToDpadLeft).toBeNull();
    expect(migrateSelectToDpadLeft(config)).toBe(false);
  });

  it('leaves select alone when the option was off', () => {
    const config = configWith(proto.SubType.GuitarHeroGuitar, false);
    expect(migrateSelectToDpadLeft(config)).toBe(false);
    expect(outputs(config)).toEqual([GB.Gamepad_Back, GB.Gamepad_Start]);
  });

  it('only clears the option on types it did nothing on', () => {
    const config = configWith(proto.SubType.Gamepad, true);
    expect(migrateSelectToDpadLeft(config)).toBe(true);
    expect(outputs(config)).toEqual([GB.Gamepad_Back, GB.Gamepad_Start]);
  });
});
