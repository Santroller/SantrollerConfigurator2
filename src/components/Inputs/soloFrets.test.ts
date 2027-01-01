import { describe, expect, it } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import { missingHostSoloFret, sharedSoloFret } from './soloFrets';

const RB = proto.RockBandGuitarButtonType;
const PRO = proto.ProGuitarButtonType;

const gpio = (pin: number, output: proto.IOutput): proto.IMapping => ({
  mapping: output,
  input: { gpio: { pin, pinMode: proto.PinMode.PullUp, analog: false } },
});
const usb = (
  deviceid: number,
  button: proto.IOutput,
  output: proto.IOutput = button
): proto.IMapping => ({ mapping: output, input: { usbButton: { deviceid, button } } });

describe('sharedSoloFret', () => {
  it('flags a fret and its solo fret on the same pin, from both sides', () => {
    const mappings = [
      gpio(2, { rbButton: RB.RockBandGuitar_Green }),
      gpio(3, { rbButton: RB.RockBandGuitar_Red }),
      gpio(2, { rbButton: RB.RockBandGuitar_SoloGreen }),
    ];
    expect(sharedSoloFret(mappings, 0)).toEqual({ colour: 'green', other: 2 });
    expect(sharedSoloFret(mappings, 2)).toEqual({ colour: 'green', other: 0 });
    expect(sharedSoloFret(mappings, 1)).toBeUndefined();
  });

  it('ignores disabled mappings', () => {
    const mappings = [
      gpio(2, { rbButton: RB.RockBandGuitar_Green }),
      { ...gpio(2, { rbButton: RB.RockBandGuitar_SoloGreen }), disabled: true },
    ];
    expect(sharedSoloFret(mappings, 0)).toBeUndefined();
    expect(sharedSoloFret(mappings, 1)).toBeUndefined();
  });

  it('ignores separate pins, other colours and other inputs that only differ in unset fields', () => {
    const mappings = [
      gpio(2, { rbButton: RB.RockBandGuitar_Green }),
      gpio(4, { rbButton: RB.RockBandGuitar_SoloGreen }),
      gpio(2, { rbButton: RB.RockBandGuitar_SoloRed }),
    ];
    expect(sharedSoloFret(mappings, 0)).toBeUndefined();
    const nulls: proto.IMapping = {
      mapping: { rbButton: RB.RockBandGuitar_SoloGreen, proButton: null },
      input: {
        gpio: { analog: false, pin: 2, pinMode: proto.PinMode.PullUp, ignoreWhenFloating: null },
        usbButton: null,
      },
    };
    expect(sharedSoloFret([mappings[0], nulls], 0)).toEqual({ colour: 'green', other: 1 });
  });

  it('flags pro guitar frets too', () => {
    const mappings = [
      gpio(5, { proButton: PRO.ProGuitar_Orange }),
      gpio(5, { proButton: PRO.ProGuitar_SoloOrange }),
    ];
    expect(sharedSoloFret(mappings, 0)).toEqual({ colour: 'orange', other: 1 });
  });
});

describe('missingHostSoloFret', () => {
  it('flags a host fret whose solo fret is not mapped, and adds it from the same slot', () => {
    const mappings = [usb(1, { rbButton: RB.RockBandGuitar_Blue })];
    expect(missingHostSoloFret(mappings, 0)).toEqual({
      colour: 'blue',
      add: usb(1, { rbButton: RB.RockBandGuitar_SoloBlue }),
    });
  });

  it('keeps a non fret output for the solo fret', () => {
    const key = { keycode: 4 };
    const mappings = [usb(1, { rbButton: RB.RockBandGuitar_Green }, key)];
    expect(missingHostSoloFret(mappings, 0)?.add).toEqual(
      usb(1, { rbButton: RB.RockBandGuitar_SoloGreen }, key)
    );
  });

  it('is satisfied by a solo fret from the same slot, whatever it outputs', () => {
    const mappings = [
      usb(1, { rbButton: RB.RockBandGuitar_Green }),
      usb(1, { rbButton: RB.RockBandGuitar_SoloGreen }, { keycode: 4 }),
    ];
    expect(missingHostSoloFret(mappings, 0)).toBeUndefined();
    expect(missingHostSoloFret(mappings, 1)).toBeUndefined();
  });

  it('wants the solo fret from the same slot and host type', () => {
    const mappings: proto.IMapping[] = [
      usb(1, { rbButton: RB.RockBandGuitar_Green }),
      usb(2, { rbButton: RB.RockBandGuitar_SoloGreen }),
      {
        mapping: { rbButton: RB.RockBandGuitar_SoloGreen },
        input: { btButton: { deviceid: 1, button: { rbButton: RB.RockBandGuitar_SoloGreen } } },
      },
    ];
    expect(missingHostSoloFret(mappings, 0)?.colour).toBe('green');
  });

  it('leaves GPIO frets alone', () => {
    expect(
      missingHostSoloFret([gpio(2, { rbButton: RB.RockBandGuitar_Green })], 0)
    ).toBeUndefined();
  });

  it('matches the default USB host mappings for a Rock Band guitar', async () => {
    const { getUsbHostDefaults } = await import('../Defaults/defaultMappings');
    for (const emulated of [
      proto.SubType.RockBandGuitar,
      proto.SubType.GuitarHeroGuitar,
      proto.SubType.Gamepad,
    ]) {
      const mappings = getUsbHostDefaults(proto.SubType.RockBandGuitar, 1, emulated);
      mappings.forEach((_, idx) => {
        expect(missingHostSoloFret(mappings, idx)).toBeUndefined();
        expect(sharedSoloFret(mappings, idx)).toBeUndefined();
      });
    }
  });
});
