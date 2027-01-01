import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GuideDriver } from './guideConfig';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});

const { initialConfig, useConfigStore } =
  await import('@/components/SettingsContext/SettingsContext');
const { ensureDriver, findDriver } = await import('./guideConfig');

const DRIVER: GuideDriver = {
  kind: 'wii',
  pins: ({ wii }) => [wii?.i2c?.sda, wii?.i2c?.scl],
  wire: (device) => {
    device.wii!.i2c = { ...device.wii!.i2c, sda: 18, scl: 19, block: 1 };
  },
};
const state = () => useConfigStore.getState();
const pins = () => {
  const i2c = findDriver(state(), DRIVER)?.device.wii?.i2c;
  return i2c && [i2c.sda, i2c.scl];
};
const addWith = (sda: number, scl: number) =>
  state().addDevice('wii', undefined, (device) => {
    device.wii!.i2c = { ...device.wii!.i2c, sda, scl };
  });

describe('turning on a guide driver', () => {
  beforeEach(() =>
    useConfigStore.setState({
      ...initialConfig,
      deviceStatus: {},
      saveConfig: () => Promise.resolve(false),
    })
  );
  afterEach(() => useConfigStore.setState({ ...initialConfig }));

  it('adds it on the pins the guide wires', () => {
    expect(findDriver(state(), DRIVER)).toBeUndefined();
    ensureDriver(DRIVER);
    expect(pins()).toEqual([18, 19]);
  });

  it('gives one without its pins picked the guide pins, rather than adding another', () => {
    const id = addWith(-1, -1);
    expect(findDriver(state(), DRIVER)).toBeUndefined();
    expect(ensureDriver(DRIVER)).toBe(id);
    expect(pins()).toEqual([18, 19]);
    expect(Object.keys(state().deviceStatus)).toHaveLength(1);
  });

  it('leaves one on other pins alone', () => {
    const id = addWith(4, 5);
    expect(ensureDriver(DRIVER)).toBe(id);
    expect(pins()).toEqual([4, 5]);
  });
});
