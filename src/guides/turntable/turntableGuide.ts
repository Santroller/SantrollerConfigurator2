import { finishSteps } from '../finish/finishSteps';
import { targetProgress } from '../guitar/guitarMappingUtils';
import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import {
  TurntableBaseStep,
  TurntableCheck,
  TurntableIntroStep,
  TurntablePlattersStep,
} from './turntableGuideSteps';
import { BASE_PINOUT, baseTarget, isPlatterConfigured, isTurntableProfile } from './turntableSetup';

const BASE_TARGETS = BASE_PINOUT.map(baseTarget);

export const DJ_TURNTABLE_GUIDE: GuideSource = {
  id: 'dj-turntable',
  category: 'turntable',
  page: PLAIN_PAGE,
  steps: [
    { id: 'tt-intro', render: TurntableIntroStep },
    {
      id: 'tt-platters',
      render: TurntablePlattersStep,
      // A turntable can have just the one
      driver: (state) => isPlatterConfigured(state, true) || isPlatterConfigured(state, false),
    },
    {
      id: 'tt-base',
      render: TurntableBaseStep,
      // Another kind of profile has some of the same buttons, which aren't these ones
      progress: (state) =>
        isTurntableProfile(state)
          ? targetProgress(state, BASE_TARGETS)
          : { done: 0, total: BASE_TARGETS.length, pins: true },
    },
    ...finishSteps('dj-turntable', { check: TurntableCheck }),
  ],
};
