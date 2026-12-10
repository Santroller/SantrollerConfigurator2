import { proto } from '@/components/SettingsContext/config';
import { isAnalogInput } from './inputRegistry';

// A MIDI note that takes its velocity from how hard an analog input is hit turns on once the input passes
// its trigger, so the softest hit that plays is the trigger value. The velocity range (mapping.min, the
// softest hit, to mapping.max, the hardest) starts there too, rather than being set separately.
// The trigger the firmware uses for such a note, or undefined when the note isn't one, or its trigger
// isn't a threshold (exact and range triggers don't mark a softest hit).
export function midiVelocityTrigger(mapping: proto.IMapping): number | undefined {
  const note = mapping.mapping?.midiNote;
  const input = mapping.input;
  if (note == null || note.velocity != null || !input || mapping.rapidTrigger) {
    return undefined;
  }
  if (!isAnalogInput(input)) {
    return undefined;
  }
  // As the firmware reads them: with nothing set, anything over 0 turns the note on
  const configured =
    input.digitalTrigger != null ||
    input.digitalTriggerValue != null ||
    input.digitalMaxTriggerValue != null;
  if (!configured) {
    return 0;
  }
  const trigger = input.digitalTrigger ?? proto.AnalogToDigitalTriggerType.JoyHigh;
  if (
    trigger !== proto.AnalogToDigitalTriggerType.JoyHigh &&
    trigger !== proto.AnalogToDigitalTriggerType.JoyLow
  ) {
    return undefined;
  }
  return input.digitalTriggerValue ?? 32767;
}

// Starts a calibrated velocity range at the trigger. Uncalibrated (min == max) uses the full range, and is
// left alone
export function withMidiVelocityFloor(mapping: proto.IMapping): proto.IMapping {
  const trigger = midiVelocityTrigger(mapping);
  const min = mapping.min ?? 0;
  const max = mapping.max ?? 0;
  if (trigger === undefined || min === max || min === trigger) {
    return mapping;
  }
  return { ...mapping, min: trigger };
}

// Configs from before the two were tied together can have a softest hit apart from the trigger
export function migrateMidiVelocityFloors(config: proto.IConfig): boolean {
  let changed = false;
  config.profiles?.forEach((profile) => {
    profile.mappings = profile.mappings?.map((mapping) => {
      const floored = withMidiVelocityFloor(mapping);
      changed ||= floored !== mapping;
      return floored;
    });
  });
  return changed;
}
