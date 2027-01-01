import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import { BrainslugDiscStep, BrainslugSdStep, BrainslugUsbLoaderStep } from './BrainslugGuide';
import { AuthConsolesStep, WlaStep } from './ConsoleAuthGuide';
import { FestivalConsoleStep, FestivalPcStep } from './FestivalGuide';
import { PademuGuide } from './PademuGuide';
import { Rpcs3GuitarHeroStep, Rpcs3PassthroughStep } from './Rpcs3Guide';
import { WiiBluetoothGuide } from './WiiBluetoothGuide';

// Setting up a console, emulator or game to take the controller, rather than building one. The
// Console Compatibility page links to these from the games that need them.

export const WII_BLUETOOTH_GUIDE: GuideSource = {
  id: 'wii-bluetooth',
  category: 'consoles',
  readingOnly: true,
  steps: [{ id: 'pair', render: WiiBluetoothGuide }],
};

export const WII_BRAINSLUG_GUIDE: GuideSource = {
  id: 'wii-brainslug',
  category: 'consoles',
  readingOnly: true,
  page: PLAIN_PAGE,
  steps: [
    { id: 'sd', render: BrainslugSdStep },
    { id: 'disc', render: BrainslugDiscStep },
    { id: 'usb-loader', render: BrainslugUsbLoaderStep },
  ],
};

export const PS2_PADEMU_GUIDE: GuideSource = {
  id: 'ps2-pademu',
  category: 'consoles',
  readingOnly: true,
  steps: [{ id: 'setup', render: PademuGuide }],
};

export const RPCS3_GUIDE: GuideSource = {
  id: 'rpcs3',
  category: 'consoles',
  readingOnly: true,
  page: PLAIN_PAGE,
  steps: [
    { id: 'guitar-hero', render: Rpcs3GuitarHeroStep },
    { id: 'passthrough', render: Rpcs3PassthroughStep },
  ],
};

export const FESTIVAL_GUIDE: GuideSource = {
  id: 'fortnite-festival',
  category: 'consoles',
  readingOnly: true,
  page: PLAIN_PAGE,
  steps: [
    { id: 'console', render: FestivalConsoleStep },
    { id: 'pc', render: FestivalPcStep },
  ],
};

export const CONSOLE_AUTH_GUIDE: GuideSource = {
  id: 'console-auth',
  category: 'consoles',
  readingOnly: true,
  page: PLAIN_PAGE,
  steps: [
    { id: 'consoles', render: AuthConsolesStep },
    { id: 'wla', render: WlaStep },
  ],
};
