import { proto } from './config.js';
import { supportsStarPower } from './subTypeMappings';

/**
 * Sending Select as D-pad Left on newer consoles used to be a profile option for 5-fret guitars. It's
 * the Select (Star Power) output now, so every Select mapping becomes that when the option was on. The
 * firmware still runs the option the same way. Returns whether anything changed.
 */
export function migrateSelectToDpadLeft(config: proto.IConfig): boolean {
  let changed = false;
  config.profiles?.forEach((profile) => {
    if (!profile.opts?.selectToDpadLeft) {
      return;
    }
    if (supportsStarPower(profile.opts.deviceToEmulate)) {
      profile.mappings = profile.mappings?.map((m) =>
        m.mapping?.gamepadButton === proto.GamepadButtonType.Gamepad_Back
          ? { ...m, mapping: { gamepadButton: proto.GamepadButtonType.Gamepad_StarPower } }
          : m
      );
    }
    profile.opts.selectToDpadLeft = null;
    changed = true;
  });
  return changed;
}
