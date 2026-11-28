import { describe, expect, it, vi } from 'vitest';
import type { MigrateBackend } from './backend';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const { canReflash, chipForType } = await import('./migrateStore');
const { BluetoothConfigDevice } =
  await import('@/components/SettingsContext/BluetoothConfigDevice');

// Like the website on Windows: everything but an RP2040, whose bootloader gets no driver WebUSB can use
const web = { canFlash: (chip) => chip !== 'rp2040' } as Partial<MigrateBackend> as MigrateBackend;
const usb = {} as HIDDevice;

describe('reflashing a connected controller', () => {
  it('goes by the board the firmware reports', () => {
    expect(chipForType('pico_w_compat')).toBe('rp2040');
    expect(chipForType('pico2_w_compat')).toBe('rp2350');
  });

  it('works where the backend can flash the chip', () => {
    expect(canReflash(web, usb, 'pico2_w_compat')).toBe(true);
    expect(canReflash(web, usb, 'pico_w_compat')).toBe(false);
  });

  it('needs a backend and a USB connection', () => {
    expect(canReflash(null, usb, 'pico2_w_compat')).toBe(false);
    expect(canReflash(web, undefined, 'pico2_w_compat')).toBe(false);
    const bluetooth = Object.create(BluetoothConfigDevice.prototype) as HIDDevice;
    expect(canReflash(web, bluetooth, 'pico2_w_compat')).toBe(false);
  });
});
