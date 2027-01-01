import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { PS2_DRIVER } from '../adapters/ps2AdapterGuideSteps';
import { WII_DRIVER } from '../adapters/wiiAdapterGuideSteps';
import { addBhDrumDriver, BH_BUTTONS } from '../bhdrums/bhDrumSetup';
import { ensureBluetoothDevice } from '../btreceiver/btReceiverSetup';
import { configureDrumKit } from '../drums/drumSetup';
import { ensureDriver } from '../guideConfig';
import { applyRecommendedPinout, setTargetPin } from '../guitar/guitarMappingUtils';
import { addMidiDinInput, DEFAULT_MIDI_CHANNEL, MIDI_DIN_PINS } from '../mididin/midiDinSetup';
import { addPlatter, BASE_PINOUT, baseTarget } from '../turntable/turntableSetup';
import { ensureUsbHostDevice } from '../usb/usbHostUtils';
import { pickedPlainBoard } from '../wireless/wirelessSetup';
import { addWtDrumDriver } from '../wtdrums/wtDrumSetup';
import { addXbox360Rf, getXbox360RfModel } from '../xbox360rf/xbox360RfUtils';
import { needsProfile, prepareBuildProfile } from './buildProfile';

// What each build's guide sets up with its buttons, on the pins it wires
const SET_UP: Record<string, () => void> = {
  'direct-gh-guitar': () => applyRecommendedPinout('gh'),
  'direct-rb-guitar': () => applyRecommendedPinout('rb'),
  'wii-adapter': () => ensureDriver(WII_DRIVER),
  'ps2-adapter': () => ensureDriver(PS2_DRIVER),
  'usb-host': () => ensureUsbHostDevice(),
  'bt-receiver': () => {
    // A Pico without a radio uses an adapter on a USB port
    if (pickedPlainBoard()) {
      ensureUsbHostDevice();
    }
    ensureBluetoothDevice();
  },
  'xbox360-rf': () => addXbox360Rf(getXbox360RfModel()),
  // The layout and chip the guide starts on
  'drum-kit': () => configureDrumKit('gh', 'ads1115'),
  'wt-drums': addWtDrumDriver,
  'bh-drums': () => {
    addBhDrumDriver();
    BH_BUTTONS.forEach(({ target, pin }) => setTargetPin(target, pin));
  },
  'midi-din': () => addMidiDinInput(MIDI_DIN_PINS[0], DEFAULT_MIDI_CHANNEL),
  'dj-turntable': () => {
    addPlatter(true);
    addPlatter(false);
    BASE_PINOUT.forEach((base) => setTargetPin(baseTarget(base), base.pin, base.analog));
  },
};

/**
 * Sets a build up the way following its guide would, for someone who doesn't need it. Returns whether
 * that made its profile. Builds that controllers plug into only get their driver, as which
 * controllers to make profiles for is still to be picked.
 */
export function skipGuide(build: string): boolean {
  if (!useConfigStore.getState().connected) {
    return false;
  }
  prepareBuildProfile(build, true);
  SET_UP[build]?.();
  return needsProfile(build);
}
