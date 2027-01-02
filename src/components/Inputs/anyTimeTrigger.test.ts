import { describe, expect, it } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import { missesControllerInUse } from './anyTimeTrigger';

const start = { usbButton: { deviceid: 1, button: {} } } as proto.IInput;
const pin = { gpio: { pin: 3 } } as proto.IInput;
const toggle = (deviceid: number, input: proto.IInput) =>
  ({ toggle: { deviceid, input: { held: { input } } } }) as proto.IInput;
const profile = (inputAnyTime?: proto.IInputActivationTrigger, opts = {}) =>
  ({
    opts,
    assignments: [{ assignments: inputAnyTime ? [{ inputAnyTime }] : [] }],
  }) as proto.IProfile;
const check = (trigger: proto.IInputActivationTrigger, ...others: proto.IProfile[]) =>
  missesControllerInUse(trigger, 0, [profile(trigger), ...others]);

describe('missesControllerInUse', () => {
  it('finds a controller read directly or inside a toggle', () => {
    expect(check({ input: start }, profile())).toBe(true);
    expect(check({ input: toggle(7, start) }, profile())).toBe(true);
  });

  it('ignores pins and rules with no input yet', () => {
    expect(check({ input: toggle(7, pin) }, profile())).toBe(false);
    expect(check({ input: {} }, profile())).toBe(false);
  });

  it('needs another profile that can use the controller', () => {
    expect(check({ input: start })).toBe(false);
    expect(check({ input: start }, profile(undefined, { standbyLighting: {} }))).toBe(false);
  });

  it('goes away once two profiles follow the same toggle in opposite states', () => {
    const input = toggle(7, start);
    expect(check({ input }, profile({ input, inverted: true }))).toBe(false);
    expect(check({ input }, profile({ input }))).toBe(true);
    expect(check({ input }, profile({ input: toggle(8, start), inverted: true }))).toBe(true);
  });

  it('goes away once two profiles use the same selector', () => {
    const input = { cycle: { deviceid: 4, input: start } } as proto.IInput;
    expect(check({ input }, profile({ input }))).toBe(false);
  });
});
