import { finishSteps } from '../finish/finishSteps';
import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import {
  ModelHeader,
  Xbox360RfCheck,
  Xbox360RfIntroStep,
  Xbox360RfSyncStep,
  Xbox360RfWiringStep,
} from './xbox360RfGuideSteps';
import { rfAdded } from './xbox360RfUtils';

export const XBOX360_RF_GUIDE: GuideSource = {
  id: 'xbox360-rf',
  category: 'adapters',
  page: { ...PLAIN_PAGE, header: ModelHeader },
  steps: [
    { id: 'rf-intro', render: Xbox360RfIntroStep },
    { id: 'rf-wiring', render: Xbox360RfWiringStep, driver: rfAdded },
    { id: 'rf-sync', render: Xbox360RfSyncStep },
    ...finishSteps('xbox360-rf', { check: Xbox360RfCheck }),
  ],
};
