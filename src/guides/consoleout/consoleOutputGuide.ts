import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import {
  ConsoleChoiceHeader,
  ConsoleOutputIntroStep,
  ConsoleOutputTestStep,
  ConsoleOutputWiringStep,
} from './consoleOutputGuideSteps';
import { consoleChoice, isConsoleOutputConfigured } from './consoleOutputSetup';

export const CONSOLE_OUTPUT_GUIDE: GuideSource = {
  id: 'console-output',
  category: 'adapters',
  page: { ...PLAIN_PAGE, header: ConsoleChoiceHeader },
  steps: [
    { id: 'console-intro', render: ConsoleOutputIntroStep },
    {
      id: 'console-wiring',
      render: ConsoleOutputWiringStep,
      driver: (state, choices) => {
        const { target, usbHost } = consoleChoice(state, choices);
        return isConsoleOutputConfigured(state, target, usbHost);
      },
    },
    { id: 'console-test', render: ConsoleOutputTestStep },
  ],
};
