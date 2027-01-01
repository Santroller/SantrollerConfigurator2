import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import {
  CyclingInputStep,
  HeldInputStep,
  InputBehaviorHeader,
  InputBehaviorIntroStep,
  ToggleInputStep,
} from './inputBehaviorGuideSteps';

export const INPUT_BEHAVIOR_GUIDE: GuideSource = {
  id: 'input-behavior',
  category: 'mods',
  page: { ...PLAIN_PAGE, header: InputBehaviorHeader },
  steps: [
    { id: 'intro', render: InputBehaviorIntroStep },
    { id: 'cycling', render: CyclingInputStep },
    { id: 'toggle', render: ToggleInputStep },
    { id: 'held', render: HeldInputStep },
  ],
};
