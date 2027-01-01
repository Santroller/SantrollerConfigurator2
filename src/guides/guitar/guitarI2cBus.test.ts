import { afterEach, expect, it, vi } from 'vitest';
import { createDeviceConfig } from '@/components/Devices/deviceRegistry';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});

const { DeviceStatus, initialConfig, useConfigStore } =
  await import('@/components/SettingsContext/SettingsContext');
const { guitarI2cBus } = await import('./guitarMappingUtils');

const withWii = (sda: number, scl: number) => {
  const device = createDeviceConfig('wii', 0);
  device.wii!.i2c = { ...device.wii!.i2c, sda, scl };
  useConfigStore.setState({
    ...initialConfig,
    deviceStatus: { 0: new DeviceStatus('0', 'wii', device) },
  });
  return guitarI2cBus(useConfigStore.getState());
};

afterEach(() => useConfigStore.setState({ ...initialConfig }));

it('joins the bus of a device that has its pins, and not one that has none yet', () => {
  expect(withWii(4, 5)).toMatchObject({ sda: 4, scl: 5 });
  const unset = withWii(-1, -1);
  expect(unset.sda).toBeGreaterThanOrEqual(0);
  expect(unset.scl).toBeGreaterThanOrEqual(0);
});
