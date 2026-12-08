import { AssignmentsBasicsStep } from '../setup/assignmentsSteps';
import {
  SetupDevicesIntroStep,
  SetupLayoutStep,
  SetupProfilesIntroStep,
} from '../setup/setupGuideSteps';
import { GuideSource } from '../types';
import { ProfileOrderStep } from './profileOrderStep';

// A tour of the configurator itself: where things are, what devices and profiles are, how a
// profile gets picked and which one wins when several match. It needs no controller, so it works before or after the setup guide.
export const USING_SANTROLLER_GUIDE: GuideSource = {
  id: 'using-santroller',
  category: 'basics',
  steps: [
    { id: 'layout', render: SetupLayoutStep },
    { id: 'devices', render: SetupDevicesIntroStep },
    { id: 'profiles', render: SetupProfilesIntroStep },
    { id: 'assignments', render: AssignmentsBasicsStep },
    { id: 'order', render: ProfileOrderStep },
  ],
};
