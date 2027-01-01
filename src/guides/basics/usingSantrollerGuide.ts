import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import { AssignmentsBasicsStep, YourProfilesStep } from './assignmentsSteps';
import {
  DevicesStep,
  LayoutStep,
  ProfilesStep,
  Santroller1Step,
  StandbyStep,
  TroubleshootingStep,
} from './basicsSteps';
import { ProfileOrderStep } from './profileOrderStep';

// A tour of the configurator itself: where things are, what devices and profiles are, how a
// profile gets picked and which one wins when several match, and what to try when something isn't
// working. Each part can be gone straight to, or read in order. It needs no controller, but shows the connected one's own profiles.
export const USING_SANTROLLER_GUIDE: GuideSource = {
  id: 'using-santroller',
  category: 'basics',
  page: PLAIN_PAGE,
  steps: [
    { id: 'layout', render: LayoutStep },
    { id: 'devices', render: DevicesStep },
    { id: 'profiles', render: ProfilesStep },
    { id: 'assignments', render: AssignmentsBasicsStep },
    { id: 'order', render: ProfileOrderStep },
    { id: 'yourProfiles', render: YourProfilesStep },
    { id: 'standby', render: StandbyStep },
    { id: 'help', render: TroubleshootingStep },
    { id: 'santroller1', render: Santroller1Step },
  ],
};
