import { finishSteps } from '../finish/finishSteps';
import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import {
  MidiDinCheck,
  MidiDinIntroStep,
  MidiDinSetupStep,
  MidiDinWiringStep,
} from './midiDinGuideSteps';
import { isMidiDinConfigured } from './midiDinSetup';

export const MIDI_DIN_GUIDE: GuideSource = {
  id: 'midi-din',
  category: 'drums',
  page: PLAIN_PAGE,
  steps: [
    { id: 'din-intro', render: MidiDinIntroStep },
    { id: 'din-wiring', render: MidiDinWiringStep },
    { id: 'din-setup', render: MidiDinSetupStep, driver: isMidiDinConfigured },
    ...finishSteps('midi-din', { check: MidiDinCheck }),
  ],
};
