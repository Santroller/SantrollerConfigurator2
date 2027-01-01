import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import { LedIntroStep, LedReviewStep, LedWiringStep } from './ledGuideSteps';
import { isLedConfigured } from './ledUtils';

export const RGB_LED_GUIDE: GuideSource = {
  id: 'rgb-leds',
  category: 'mods',
  page: PLAIN_PAGE,
  steps: [
    { id: 'led-intro', render: LedIntroStep },
    { id: 'led-wiring', render: LedWiringStep, driver: isLedConfigured },
    { id: 'led-test', render: LedReviewStep },
  ],
};
