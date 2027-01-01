import { finishSteps } from '../finish/finishSteps';
import { findDriver } from '../guideConfig';
import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import { PS2_DRIVER, Ps2Check, PS2IntroStep, PS2WiringStep } from './ps2AdapterGuideSteps';

export const PS2_ADAPTER_GUIDE: GuideSource = {
  id: 'ps2-adapter',
  category: 'adapters',
  page: PLAIN_PAGE,
  steps: [
    { id: 'ps2-intro', render: PS2IntroStep },
    {
      id: 'ps2-wiring',
      render: PS2WiringStep,
      driver: (state) => !!findDriver(state, PS2_DRIVER),
    },
    ...finishSteps('ps2-adapter', { check: Ps2Check }),
  ],
};
