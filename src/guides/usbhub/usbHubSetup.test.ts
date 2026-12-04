import { describe, expect, it } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import { forcesNonHubMode, hubPins, hubProfiles } from './usbHubSetup';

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
});
