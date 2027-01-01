import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import {
  UsbPointer,
  XboxAuthIntroStep,
  XboxAuthTestStep,
  XboxAuthWiringStep,
} from './xboxAuthGuideSteps';
import { authChipPinsSet, findAuthChip } from './xboxAuthSetup';

export const XBOX_AUTH_GUIDE: GuideSource = {
  id: 'xbox-auth',
  category: 'adapters',
  page: { ...PLAIN_PAGE, header: UsbPointer },
  steps: [
    { id: 'auth-intro', render: XboxAuthIntroStep },
    {
      id: 'auth-wiring',
      render: XboxAuthWiringStep,
      driver: (state) => authChipPinsSet(findAuthChip(state)?.device.xboxOneAuth),
    },
    { id: 'auth-test', render: XboxAuthTestStep },
  ],
};
