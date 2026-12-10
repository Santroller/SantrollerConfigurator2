import { describe, expect, it } from 'vitest';
import { proto } from '@/components/SettingsContext/config';
import {
  midiVelocityTrigger,
  migrateMidiVelocityFloors,
  withMidiVelocityFloor,
} from './midiVelocityFloor';

const analog: proto.IInput = { gpio: { pin: 26, pinMode: proto.PinMode.Floating, analog: true } };
const note = (input: proto.IInput, extra: Partial<proto.IMapping> = {}): proto.IMapping => ({
  input,
  mapping: { midiNote: { channel: 10, note: 38 } },
  ...extra,
});

describe('midi velocity floor', () => {
  it('is the trigger of an analog note', () => {
    expect(
      midiVelocityTrigger(
        note({
          ...analog,
          digitalTrigger: proto.AnalogToDigitalTriggerType.JoyHigh,
          digitalTriggerValue: 4300,
        })
      )
    ).toBe(4300);
    // as the firmware defaults them
    expect(midiVelocityTrigger(note(analog))).toBe(0);
    expect(
      midiVelocityTrigger(
        note({ ...analog, digitalTrigger: proto.AnalogToDigitalTriggerType.JoyLow })
      )
    ).toBe(32767);
  });

  it("isn't there for range triggers, fixed velocities or digital inputs", () => {
    expect(
      midiVelocityTrigger(
        note({ ...analog, digitalTrigger: proto.AnalogToDigitalTriggerType.Range })
      )
    ).toBeUndefined();
    expect(
      midiVelocityTrigger({
        input: analog,
        mapping: { midiNote: { channel: 10, note: 38, velocity: 100 } },
      })
    ).toBeUndefined();
    expect(
      midiVelocityTrigger(note({ gpio: { pin: 2, pinMode: proto.PinMode.PullUp, analog: false } }))
    ).toBeUndefined();
  });

  it('starts a calibrated range at the trigger, and leaves an uncalibrated one alone', () => {
    const input = { ...analog, digitalTriggerValue: 4300 };
    expect(withMidiVelocityFloor(note(input, { min: 100, max: 40000 })).min).toBe(4300);
    const uncalibrated = note(input, { min: 0, max: 0 });
    expect(withMidiVelocityFloor(uncalibrated)).toBe(uncalibrated);
  });

  it('migrates configs with a separate softest hit', () => {
    const config: proto.IConfig = {
      profiles: [
        {
          opts: { uid: 1, name: 'Drums' } as proto.IProfileOpts,
          mappings: [note({ ...analog, digitalTriggerValue: 4300 }, { min: 0, max: 40000 })],
        },
      ],
    };
    expect(migrateMidiVelocityFloors(config)).toBe(true);
    expect(config.profiles![0].mappings![0].min).toBe(4300);
    expect(migrateMidiVelocityFloors(config)).toBe(false);
  });
});
