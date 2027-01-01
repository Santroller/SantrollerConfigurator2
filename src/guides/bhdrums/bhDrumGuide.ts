import { finishSteps } from '../finish/finishSteps';
import { targetProgress } from '../guitar/guitarMappingUtils';
import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import {
  BhDrumButtonsStep,
  BhDrumCheck,
  BhDrumIntroStep,
  BhDrumWiringStep,
} from './bhDrumGuideSteps';
import { BH_BUTTONS, isBhDrumConfigured } from './bhDrumSetup';

export const BH_DRUM_GUIDE: GuideSource = {
  id: 'bh-drums',
  category: 'drums',
  page: PLAIN_PAGE,
  steps: [
    { id: 'bh-intro', render: BhDrumIntroStep },
    { id: 'bh-wiring', render: BhDrumWiringStep, driver: isBhDrumConfigured },
    {
      id: 'bh-buttons',
      render: BhDrumButtonsStep,
      progress: (state) =>
        targetProgress(
          state,
          BH_BUTTONS.map(({ target }) => target)
        ),
    },
    ...finishSteps('bh-drums', { check: BhDrumCheck }),
  ],
};
