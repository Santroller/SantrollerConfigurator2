import { finishSteps } from '../finish/finishSteps';
import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import { WtDrumCheck, WtDrumIntroStep, WtDrumWiringStep } from './wtDrumGuideSteps';
import { isWtDrumConfigured } from './wtDrumSetup';

export const WT_DRUM_GUIDE: GuideSource = {
  id: 'wt-drums',
  category: 'drums',
  page: PLAIN_PAGE,
  steps: [
    { id: 'wt-intro', render: WtDrumIntroStep },
    { id: 'wt-wiring', render: WtDrumWiringStep, driver: isWtDrumConfigured },
    ...finishSteps('wt-drums', { check: WtDrumCheck }),
  ],
};
