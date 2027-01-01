import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import {
  PeripheralFlashStep,
  PeripheralIntroStep,
  PeripheralTestStep,
  PeripheralWiringStep,
} from './peripheralGuideSteps';
import { findWiredPeripheral } from './peripheralSetup';

export const PERIPHERAL_PICO_GUIDE: GuideSource = {
  id: 'peripheral-pico',
  category: 'mods',
  page: PLAIN_PAGE,
  steps: [
    { id: 'periph-intro', render: PeripheralIntroStep },
    { id: 'periph-flash', render: PeripheralFlashStep },
    {
      id: 'periph-wiring',
      render: PeripheralWiringStep,
      driver: (state) => !!findWiredPeripheral(state),
    },
    { id: 'periph-test', render: PeripheralTestStep },
  ],
};
