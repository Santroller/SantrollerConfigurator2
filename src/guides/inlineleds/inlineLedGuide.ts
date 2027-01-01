import { GuideSource } from '../types';
import { InlineLedWiringStep } from './inlineLedGuideSteps';

export const INLINE_LED_GUIDE: GuideSource = {
  id: 'inline-leds',
  category: 'mods',
  readingOnly: true,
  steps: [{ id: 'inline-wiring', render: InlineLedWiringStep }],
};
