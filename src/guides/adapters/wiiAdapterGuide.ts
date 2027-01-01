import { finishSteps } from '../finish/finishSteps';
import { findDriver } from '../guideConfig';
import { PLAIN_PAGE } from '../plainPage';
import { GuideSource, GuideStepSource } from '../types';
import {
  WII_DRIVER,
  WiiCheck,
  wiiGuitarProfile,
  WiiIntroStep,
  WiiTiltStep,
  WiiWiringStep,
} from './wiiAdapterGuideSteps';

const TILT: GuideStepSource = {
  id: 'wii-tilt',
  render: WiiTiltStep,
  // Only guitars use it. Without a controller there's no telling, so it's there to read.
  visible: ({ profiles }) => !profiles || wiiGuitarProfile(profiles) !== -1,
};

export const WII_ADAPTER_GUITAR_GUIDE: GuideSource = {
  id: 'wii-adapter',
  category: 'adapters',
  page: PLAIN_PAGE,
  steps: [
    { id: 'wii-intro', render: WiiIntroStep },
    {
      id: 'wii-wiring',
      render: WiiWiringStep,
      driver: (state) => !!findDriver(state, WII_DRIVER),
    },
    // Tilt goes on the Wii guitar's profile, so it comes once the profiles are made
    ...finishSteps('wii-adapter', { check: WiiCheck }).flatMap((step) =>
      step.id === 'hostDevices' ? [step, TILT] : [step]
    ),
  ],
};
