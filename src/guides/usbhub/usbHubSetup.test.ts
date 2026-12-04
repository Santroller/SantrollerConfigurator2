import { describe, expect, it, vi } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import { ConfigState } from '@/components/SettingsContext/SettingsContext';
import { GuideContext } from '../types';
import { USB_HUB_GUIDE } from './usbHubGuide';
import {
  forcesNonHubMode,
  HOST_CHOICE,
  hubPins,
  hubProfiles,
  pickSecondaryUsbHostPin,
} from './usbHubSetup';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const profile = (
  name: string,
  deviceToEmulate: proto.SubType,
  assignments: proto.IProfileAssignmentInfo[]
): proto.IProfile => ({
  opts: { name, deviceToEmulate } as proto.IProfileOpts,
  assignments: [{ assignments }],
});

const usb = (forcedType?: proto.ConsoleMode): proto.IProfileAssignmentInfo => ({
  consoleType: { forcedType: forcedType ?? null } as proto.IUsbDeviceAssignment,
});

describe('usb hub guide', () => {
  it('follows the pin order', () => {
    expect(hubPins({ firstPin: 14, dmFirst: false })).toEqual({ dp: 14, dm: 15 });
    expect(hubPins({ firstPin: 14, dmFirst: true })).toEqual({ dp: 15, dm: 14 });
    expect(hubPins({ firstPin: -1, dmFirst: false })).toEqual({ dp: -1, dm: -1 });
  });

  it('puts only USB profiles that are not microphones on ports', () => {
    const profiles = hubProfiles([
      profile('Guitar', proto.SubType.RockBandGuitar, [usb()]),
      profile('Mic', proto.SubType.Microphone, [usb()]),
      profile('Wii only', proto.SubType.Gamepad, [{ wiiEmulation: {} }]),
      profile('Drums', proto.SubType.RockBandDrums, [usb(proto.ConsoleMode.ModePs4)]),
    ]);
    expect(profiles.map((p) => [p.index, p.name, p.forced])).toEqual([
      [0, 'Guitar', undefined],
      [3, 'Drums', proto.ConsoleMode.ModePs4],
    ]);
  });

  it('knows which forced modes keep the hub from running', () => {
    const [ps3, x360, auto] = hubProfiles([
      profile('a', proto.SubType.Gamepad, [usb(proto.ConsoleMode.ModePs3)]),
      profile('b', proto.SubType.Gamepad, [usb(proto.ConsoleMode.ModeXbox360)]),
      profile('c', proto.SubType.Gamepad, [usb()]),
    ]);
    expect(forcesNonHubMode(ps3)).toBe(false);
    expect(forcesNonHubMode(x360)).toBe(true);
    expect(forcesNonHubMode(auto)).toBe(false);
  });

  it('only adds the secondary Pico steps when a USB host is picked', () => {
    const steps = (choices: Record<string, string>) => {
      const context: GuideContext = { guitarFamily: 'gh', connected: true, choices };
      return USB_HUB_GUIDE.steps
        .filter((step) => step.visible?.(context) ?? true)
        .map((step) => step.id);
    };
    expect(steps({})).toEqual(['hub-intro', 'hub-wiring', 'hub-ports']);
    expect(steps({ [HOST_CHOICE]: 'yes' })).toEqual([
      'hub-intro',
      'hub-wiring',
      'periph-flash',
      'periph-wiring',
      'hub-usb-host',
      'hub-ports',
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
