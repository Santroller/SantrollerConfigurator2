import { CONSOLE_AUTH_LINK } from '@/guides/usb/usbHostUtils';

// What each console plays and how. The text is in the translations, under
// compatibility.entries.<id>.{games,use,connect,need,note}, where need and note can be left out.

// Pages an entry can link to, named under compatibility.links.<id>
export const LINKS = {
  authPort: CONSOLE_AUTH_LINK,
  authChip: '/guides/xbox-auth',
  auth: '/guides/console-auth',
  wla: '/guides/console-auth?step=wla',
  festivalConsole: '/guides/fortnite-festival?step=console',
  festivalPc: '/guides/fortnite-festival?step=pc',
  wiiBluetooth: '/guides/wii-bluetooth',
  brainslug: '/guides/wii-brainslug',
  consolePlug: '/guides/console-output',
  pademu: '/guides/ps2-pademu',
  rpcs3GuitarHero: '/guides/rpcs3?step=guitar-hero',
  rpcs3Passthrough: '/guides/rpcs3?step=passthrough',
  usbPort: '/guides/usb-host',
  wireless: '/guides/wireless',
} as const;

export interface CompatibilityEntry {
  id: string;
  links?: (keyof typeof LINKS)[];
}

export interface CompatibilityConsole {
  id: string;
  entries: CompatibilityEntry[];
}

const FESTIVAL: CompatibilityEntry = { id: 'festival', links: ['festivalConsole'] };
const PORTALS: CompatibilityEntry = { id: 'portals', links: ['usbPort'] };
const SINGING: CompatibilityEntry = { id: 'singing', links: ['usbPort'] };
const RB4_PS: CompatibilityEntry = { id: 'rb4Ps' };

export const CONSOLE_GROUPS: { id: string; consoles: CompatibilityConsole[] }[] = [
  {
    id: 'playstation',
    consoles: [
      {
        id: 'ps2',
        entries: [
          { id: 'ps2Usb' },
          { id: 'ps2Port', links: ['consolePlug'] },
          { id: 'ps2Pademu', links: ['pademu'] },
          { id: 'ps2KeyboardMania' },
        ],
      },
      {
        id: 'ps3',
        entries: [
          { id: 'ps3Instruments' },
          { id: 'ps3Other' },
          { id: 'ps3Ps2Games' },
          SINGING,
          PORTALS,
        ],
      },
      {
        id: 'ps4',
        entries: [RB4_PS, FESTIVAL, { id: 'ps4Other', links: ['authPort'] }, PORTALS],
      },
      {
        id: 'ps5',
        entries: [RB4_PS, FESTIVAL, { id: 'ps5Other', links: ['authPort'] }, PORTALS],
      },
    ],
  },
  {
    id: 'xbox',
    consoles: [
      { id: 'ogxbox', entries: [{ id: 'ogxbox' }] },
      {
        id: 'x360',
        entries: [{ id: 'x360Instruments' }, { id: 'x360Other' }, SINGING, PORTALS],
      },
      {
        id: 'xbone',
        entries: [
          { id: 'xboneInstruments', links: ['authPort', 'authChip', 'wla'] },
          FESTIVAL,
          { id: 'xboneOther', links: ['authPort', 'authChip'] },
          { id: 'xbonePortals', links: ['usbPort', 'authChip', 'auth'] },
        ],
      },
    ],
  },
  {
    id: 'nintendo',
    consoles: [
      {
        id: 'wii',
        entries: [
          { id: 'wiiRockBand' },
          { id: 'wiiBluetooth', links: ['wiiBluetooth'] },
          { id: 'wiiPlug', links: ['consolePlug'] },
          { id: 'wiiBrainslug', links: ['brainslug'] },
          { id: 'wiiuLive' },
          PORTALS,
        ],
      },
      { id: 'switch', entries: [{ id: 'switch' }] },
      { id: 'gamecube', entries: [{ id: 'gamecube' }] },
      { id: 'n64', entries: [{ id: 'n64' }] },
      { id: 'snes', entries: [{ id: 'snes' }] },
    ],
  },
  {
    id: 'pc',
    consoles: [
      {
        id: 'pc',
        entries: [
          { id: 'pcGames' },
          { id: 'pcFestival', links: ['festivalPc'] },
          { id: 'pcLoaders' },
          { id: 'pcKeyboardMidi' },
          { id: 'pcBluetooth', links: ['wireless'] },
        ],
      },
      {
        id: 'rpcs3',
        entries: [
          { id: 'rpcs3GuitarHero', links: ['rpcs3GuitarHero'] },
          { id: 'rpcs3Passthrough', links: ['rpcs3Passthrough'] },
        ],
      },
      { id: 'phone', entries: [{ id: 'phone', links: ['wireless'] }] },
      { id: 'ghArcade', entries: [{ id: 'ghArcade' }] },
    ],
  },
];

// Where the tabs this page used to have went, as links to them had the tab after a #
export const OLD_TABS: Record<string, string> = {
  wii: LINKS.wiiBluetooth,
  brainslug: LINKS.brainslug,
  pademu: LINKS.pademu,
  auth: LINKS.auth,
  festival: '/guides/fortnite-festival',
  rpcs3: '/guides/rpcs3',
};
