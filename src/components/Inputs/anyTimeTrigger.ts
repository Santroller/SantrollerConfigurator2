import { proto } from '@/components/SettingsContext/config';
import { isPinnedProfile } from '@/components/SettingsContext/pinnedProfiles';
import { remapSlotInputs } from './slotRemap';

// Whether the input, or one inside it, reads a plugged-in controller
function readsController(input: proto.IInput): boolean {
  let found = false;
  remapSlotInputs(input, (_kind, slotId) => {
    found = true;
    return slotId;
  });
  return found;
}

// Two profiles switch back and forth when their rules follow the same toggle in opposite states, or
// the same selector
function switchesWith(
  a: proto.IInputActivationTrigger,
  b: proto.IInputActivationTrigger | null | undefined
): boolean {
  if (a.input?.toggle && b?.input?.toggle) {
    return a.input.toggle.deviceid === b.input.toggle.deviceid && !!a.inverted !== !!b.inverted;
  }
  return !!a.input?.cycle && a.input.cycle.deviceid === b?.input?.cycle?.deviceid;
}

// A controller is only readable by the profile using it, so a Press Button Anytime rule reading one
// never matches while another profile has it, unless the profiles share a toggle or selector.
export function missesControllerInUse(
  trigger: proto.IInputActivationTrigger,
  profileIdx: number,
  profiles: proto.IProfile[] | null | undefined
): boolean {
  if (!trigger.input || !readsController(trigger.input)) {
    return false;
  }
  const others = (profiles ?? []).filter((x, idx) => idx !== profileIdx && !isPinnedProfile(x));
  return (
    others.length > 0 &&
    !others.some((profile) =>
      profile.assignments?.some((list) =>
        list.assignments?.some((item) => switchesWith(trigger, item.inputAnyTime))
      )
    )
  );
}
