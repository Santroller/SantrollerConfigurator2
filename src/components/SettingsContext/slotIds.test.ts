import { describe, expect, it, vi } from 'vitest';
import { lacksSlotIds } from '@/components/Inputs/inputRegistry';
import { proto } from './config';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const { initialConfig, useConfigStore } = await import('./SettingsContext');

const ST = proto.SubType;
const console_: proto.IProfileAssignmentInfo = { consoleType: {} };

// A guitar profile taking either a Guitar Hero or a Rock Band guitar, like the configs that numbered
// the Rock Band one wrong without slot ids
const profile = (version: number, slotIds?: [number, number]): proto.IProfile => ({
  opts: {
    uid: 1,
    name: 'Guitar',
    faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
    deviceToEmulate: ST.Gamepad,
    deviceSlotIdVersion: version,
  },
  assignments: [
    { assignments: [console_, { usbType: ST.RockBandGuitar, slotId: slotIds?.[0] }] },
    { assignments: [console_, { usbType: ST.GuitarHeroGuitar, slotId: slotIds?.[1] }] },
  ],
  mappings: [],
  leds: [],
});

function build(p: proto.IProfile) {
  useConfigStore.setState({
    ...initialConfig,
    config: proto.Config.create({ profiles: [p] }),
    mappingStatus: [{}],
    saveConfig: () => Promise.resolve(false),
  });
  return useConfigStore.getState().buildConfig().config.profiles![0];
}

const slotIdsOf = (p: proto.IProfile) =>
  p.assignments!.map((list) => list.assignments!.map((x) => x.slotId ?? null));

describe('slot ids in the saved config', () => {
  it('writes each slot its profile wide id, and none for other assignments', () => {
    // Guitar Hero (old value 3) is numbered before Rock Band (4) whichever list comes first
    expect(slotIdsOf(build(profile(3)))).toEqual([
      [null, 2],
      [null, 1],
    ]);
  });

  it('leaves profiles numbered within each list to the firmware', () => {
    expect(slotIdsOf(build(profile(1)))).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it('numbers them again rather than keeping stale ids', () => {
    expect(slotIdsOf(build(profile(3, [7, 7])))).toEqual([
      [null, 2],
      [null, 1],
    ]);
  });
});

describe('lacksSlotIds', () => {
  it('finds profiles saved before slot ids', () => {
    expect(lacksSlotIds({ profiles: [profile(3)] })).toBe(true);
  });

  it('is happy once every slot has its id', () => {
    expect(lacksSlotIds({ profiles: [profile(3, [2, 1])] })).toBe(false);
  });

  it('ignores profiles the firmware numbers itself', () => {
    expect(lacksSlotIds({ profiles: [profile(1)] })).toBe(false);
    expect(lacksSlotIds({ profiles: [] })).toBe(false);
  });
});
