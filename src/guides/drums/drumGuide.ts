import { finishSteps } from '../finish/finishSteps';
import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import { DrumCheck, DrumIntroStep, DrumPadWiringStep } from './drumGuideSteps';
import { isDrumKitConfigured } from './drumSetup';

export const DRUM_KIT_GUIDE: GuideSource = {
  id: 'drum-kit',
  category: 'drums',
  page: PLAIN_PAGE,
  steps: [
    { id: 'drum-intro', render: DrumIntroStep },
    { id: 'drum-wiring', render: DrumPadWiringStep, driver: isDrumKitConfigured },
    ...finishSteps('drum-kit', { check: DrumCheck }),
  ],
};
