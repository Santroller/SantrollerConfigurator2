import { describe, expect, it, vi } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import type { ConfigState } from '@/components/SettingsContext/SettingsContext';
import { buildProfileIndex } from '../setup/buildProfile';
import { GH_GUITAR_GUIDE } from './guitarGuide';
import { GUITAR_TARGETS, isWiredGuitar, PinMappingTarget } from './guitarMappingUtils';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const { GuitarHeroGuitar } = proto.SubType;

function progressOf(stepId: string, mappings: proto.IMapping[]) {
  const step = GH_GUITAR_GUIDE.steps.find(({ id }) => id === stepId);
  return step?.progress?.({
    config: { profiles: [{ opts: { deviceToEmulate: GuitarHeroGuitar }, mappings }] },
    currentProfile: 0,
  } as unknown as ConfigState);
}

const strum = (target: PinMappingTarget, pin: number): proto.IMapping =>
  ({
    mapping: { gamepadButton: target.id },
    input: { gpio: { pin, pinMode: proto.PinMode.PullUp, analog: false } },
  }) as proto.IMapping;

describe('guitar guide progress', () => {
  it('has nothing set up on an empty profile', () => {
    expect(progressOf('strum', [])).toEqual({ done: 0, total: 2, pins: true });
    expect(progressOf('frets', [])).toEqual({ done: 0, total: 5, pins: true });
  });

  it('counts the inputs with a pin', () => {
    expect(progressOf('strum', [strum(GUITAR_TARGETS.STRUM_UP, 5)])).toEqual({
      done: 1,
      total: 2,
      pins: true,
    });
  });

  it('leaves out an input whose pin is not picked', () => {
    expect(progressOf('strum', [strum(GUITAR_TARGETS.STRUM_UP, -1)])).toEqual({
      done: 0,
      total: 2,
      pins: true,
    });
  });
});

describe('a guitar plugged in over USB', () => {
  const usb = (target: PinMappingTarget): proto.IMapping =>
    ({
      mapping: { gamepadButton: target.id },
      input: { usbButton: { deviceid: 1, button: { gamepadButton: target.id } } },
    }) as proto.IMapping;
  const { STRUM_UP, STRUM_DOWN, START } = GUITAR_TARGETS;
  const profile = (...mappings: proto.IMapping[]) =>
    ({ opts: { deviceToEmulate: GuitarHeroGuitar }, mappings }) as proto.IProfile;

  it('has no pins assigned', () => {
    expect(progressOf('strum', [usb(STRUM_UP), usb(STRUM_DOWN)])?.done).toBe(0);
  });

  it('is not one the guide sets up, even with a button of its own wired', () => {
    const plugged = profile(usb(STRUM_UP), usb(STRUM_DOWN), strum(START, 3));
    expect(isWiredGuitar(plugged, 'gh')).toBe(false);
    expect(buildProfileIndex('direct-gh-guitar', [plugged], 0)).toBe(-1);
    expect(buildProfileIndex('direct-gh-guitar', [plugged, profile()], 0)).toBe(1);
  });

  it('leaves a wired guitar with one plugged in input as one', () => {
    expect(isWiredGuitar(profile(strum(STRUM_UP, 1), strum(STRUM_DOWN, 2), usb(START)), 'gh')).toBe(
      true
    );
    expect(isWiredGuitar(profile(), 'gh')).toBe(true);
  });
});

describe('the profile the setup guide gives a guitar build', () => {
  const { Gamepad, RockBandDrums, RockBandGuitar } = proto.SubType;
  const index = (build: string, types: proto.SubType[], current = 0) =>
    buildProfileIndex(
      build,
      types.map((deviceToEmulate) => ({ opts: { deviceToEmulate } }) as proto.IProfile),
      current
    );

  it('is the current one when it fits', () => {
    expect(index('direct-rb-guitar', [RockBandGuitar])).toBe(0);
    expect(index('direct-rb-guitar', [RockBandGuitar, RockBandGuitar], 1)).toBe(1);
  });

  it('is never the other kind of guitar', () => {
    expect(index('direct-rb-guitar', [GuitarHeroGuitar, RockBandGuitar])).toBe(1);
    expect(index('direct-rb-guitar', [GuitarHeroGuitar])).toBe(-1);
    expect(index('direct-gh-guitar', [Gamepad, RockBandGuitar], 1)).toBe(-1);
  });

  it('is never another kind of controller', () => {
    expect(index('direct-rb-guitar', [Gamepad, RockBandGuitar])).toBe(1);
    expect(index('direct-rb-guitar', [Gamepad])).toBe(-1);
    expect(index('drum-kit', [Gamepad, GuitarHeroGuitar], 1)).toBe(-1);
    expect(index('drum-kit', [Gamepad, RockBandDrums])).toBe(1);
    expect(index('drum-kit', [])).toBe(-1);
  });
});
