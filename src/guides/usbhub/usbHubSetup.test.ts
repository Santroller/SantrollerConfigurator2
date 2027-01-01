import { describe, expect, it, vi } from 'vitest';
import { ConfigState } from '@/components/SettingsContext/SettingsContext';
import { GuideContext } from '../types';
import { USB_HUB_GUIDE } from './usbHubGuide';
import { HOST_CHOICE, hubPins, pickSecondaryUsbHostPin } from './usbHubSetup';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

describe('usb hub guide', () => {
  it('follows the pin order', () => {
    expect(hubPins({ firstPin: 14, dmFirst: false })).toEqual({ dp: 14, dm: 15 });
    expect(hubPins({ firstPin: 14, dmFirst: true })).toEqual({ dp: 15, dm: 14 });
    expect(hubPins({ firstPin: -1, dmFirst: false })).toEqual({ dp: -1, dm: -1 });
  });

  it('only adds the secondary Pico steps when one is picked', () => {
    const steps = (choices: Record<string, string>) => {
      const context: GuideContext = { connected: true, choices };
      return USB_HUB_GUIDE.steps
        .filter((step) => step.visible?.(context) ?? true)
        .map((step) => step.id);
    };
    expect(steps({})).toEqual(['hub-intro', 'hub-wiring', 'hub-test']);
    expect(steps({ [HOST_CHOICE]: 'yes' })).toEqual([
      'hub-intro',
      'hub-wiring',
      'periph-flash',
      'periph-wiring',
      'hub-usb-host',
      'hub-test',
    ]);
  });

  it("keeps the secondary Pico's USB host off its bus, ID pin and devices", () => {
    const state = {
      deviceStatus: {
        main: { id: 'main', type: 'usbHubOutput', device: { usbHubOutput: { firstPin: 2 } } },
        sub: {
          id: 'sub',
          type: 'ws2812',
          parentId: 'periph',
          device: { ws2812: { pin: 4 } },
        },
      },
    } as unknown as ConfigState;
    const boot = { sda: 0, scl: 1, idPin: 2, pico2: false };
    // GP2 is the ID pin and GP4 has a device on it, and the main Pico's own pins don't count
    expect(pickSecondaryUsbHostPin(state, 'periph', boot)).toBe(6);
    expect(pickSecondaryUsbHostPin(state, 'periph', { ...boot, idPin: 22 })).toBe(2);
  });
});
