import { create } from 'zustand';
import { CONSOLE_AUTH_LINK } from '../usb/usbHostUtils';

// A new build, or a controller moving over from Santroller 1. The setup guide's steps depend on it.
export type SetupPath = 'fresh' | 'santroller1';

// What a fresh controller is being built as: a build guide's id, whose page the setup guide
// opens, or 'other' for the generic devices and profile steps
export type SetupBuild = string;

export const OTHER_BUILD = 'other';

// How controllers connect to a build: over USB, MIDI, Bluetooth or through an adapter
export type PlugIn = 'usb' | 'midi' | 'wii' | 'ps2' | 'bluetooth' | 'xbox360rf';

// Build guides that make a whole controller, and are what the setup guide offers.
// wired: the controller only uses the board's own pins, so its profile claims them, letting a
//   second such profile (Bluetooth, a keyboard layout) take turns with it
// recipes: the assignment setups that fit it, shown before the rest
// instrument: a guitar or drums, so its guide asks which games it's for and sets up Fortnite Festival
// plugIn: controllers plug into it, over USB, MIDI or an adapter, so its guide asks which ones and
//   makes a profile for each
interface Build {
  wired: boolean;
  recipes: string[];
  instrument?: 'guitar' | 'drums';
  plugIn?: PlugIn;
}

const DIRECT_GUITAR: Build = {
  wired: true,
  recipes: ['usb', 'wiredWireless', 'festivalWired'],
  instrument: 'guitar',
};

export const BUILDS: Record<string, Build> = {
  'direct-gh-guitar': DIRECT_GUITAR,
  'direct-rb-guitar': DIRECT_GUITAR,
  'wii-adapter': {
    wired: false,
    recipes: ['adapter', 'festivalAdapter'],
    instrument: 'guitar',
    plugIn: 'wii',
  },
  'ps2-adapter': {
    wired: false,
    recipes: ['adapter', 'festivalAdapter'],
    instrument: 'guitar',
    plugIn: 'ps2',
  },
  'usb-host': { wired: false, recipes: ['twoPlayers'], plugIn: 'usb' },
  'bt-receiver': { wired: false, recipes: [], plugIn: 'bluetooth' },
  'xbox360-rf': { wired: false, recipes: [], plugIn: 'xbox360rf' },
  'drum-kit': { wired: true, recipes: ['usb', 'wiredWireless'], instrument: 'drums' },
  'wt-drums': { wired: true, recipes: ['usb', 'wiredWireless'], instrument: 'drums' },
  'bh-drums': { wired: false, recipes: [], instrument: 'drums' },
  'midi-din': { wired: false, recipes: [], instrument: 'drums', plugIn: 'midi' },
  'dj-turntable': { wired: true, recipes: ['usb', 'wiredWireless'] },
};

export const MAIN_BUILDS = Object.keys(BUILDS);

// Parts that go on top of a build, which the setup guide links to the guides for once it's built
export const EXTRAS = ['wireless', 'console-auth', 'xbox-auth-chip', 'rgb-leds', 'console-output'];

export const hasUsbPort = (build: SetupBuild | null) =>
  build != null && BUILDS[build]?.plugIn === 'usb';

// The guide page for an extra
export function extraLink(extra: string, build: SetupBuild | null): string {
  switch (extra) {
    case 'console-auth':
      // A build with a USB port already only needs to know what to plug into it
      return hasUsbPort(build) ? CONSOLE_AUTH_LINK : '/guides/usb-host';
    case 'xbox-auth-chip':
      return '/guides/xbox-auth';
    default:
      return `/guides/${extra}`;
  }
}

// The setup guide's steps that open other guides, which those guides lead back to. It's in their URL,
// so it lasts through a reload, and a guide opened from anywhere else doesn't have it.
const RETURN_PARAM = 'setup';
const RETURN_STEPS = ['build', 'extras'] as const;
export type SetupReturn = (typeof RETURN_STEPS)[number];

export function fromSetup(link: string, step: SetupReturn): string {
  return `${link}${link.includes('?') ? '&' : '?'}${RETURN_PARAM}=${step}`;
}

export function setupReturn(params: URLSearchParams): SetupReturn | undefined {
  return RETURN_STEPS.find((step) => step === params.get(RETURN_PARAM));
}

// Bluetooth output isn't offered on a Bluetooth receiver, as its radio is already busy with the
// controllers
export function extrasFor(build: SetupBuild | null) {
  return EXTRAS.filter((extra) => !(extra === 'wireless' && build === 'bt-receiver'));
}

const PATH_STORAGE_KEY = 'santroller.guides.setup.path';
const BUILD_STORAGE_KEY = 'santroller.guides.setup.build';
const OPENED_STORAGE_KEY = 'santroller.guides.setup.opened';

function loadPath(): SetupPath {
  try {
    return localStorage.getItem(PATH_STORAGE_KEY) === 'santroller1' ? 'santroller1' : 'fresh';
  } catch {
    return 'fresh';
  }
}

function loadBuild(): SetupBuild | null {
  try {
    const build = localStorage.getItem(BUILD_STORAGE_KEY);
    // Both guitars used to be one build, with the kind picked inside it
    if (build === 'direct-pico-guitar') {
      return localStorage.getItem('santroller_guitar_family') === 'rb'
        ? 'direct-rb-guitar'
        : 'direct-gh-guitar';
    }
    return build;
  } catch {
    return null;
  }
}

function loadOpened(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(OPENED_STORAGE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((extra) => EXTRAS.includes(extra)) : [];
  } catch {
    return [];
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage issues
  }
}

export const useSetupPath = create<{
  path: SetupPath;
  setPath: (path: SetupPath) => void;
  build: SetupBuild | null;
  setBuild: (build: SetupBuild) => void;
  // The extras whose guides have been opened for this controller
  opened: string[];
  addOpened: (extra: string) => void;
  clearOpened: () => void;
  // The desktop app flashed the controller and connected to it (and brought its Santroller 1
  // config over), so the guide skips those steps. Only for this session.
  flashedHere: boolean;
  setFlashedHere: (flashedHere: boolean) => void;
}>((set, get) => ({
  path: loadPath(),
  setPath: (path) => {
    store(PATH_STORAGE_KEY, path);
    set({ path });
  },
  build: loadBuild(),
  setBuild: (build) => {
    store(BUILD_STORAGE_KEY, build);
    set({ build });
  },
  opened: loadOpened(),
  addOpened: (extra) => {
    const opened = [...new Set([...get().opened, extra])];
    store(OPENED_STORAGE_KEY, JSON.stringify(opened));
    set({ opened });
  },
  clearOpened: () => {
    store(OPENED_STORAGE_KEY, '[]');
    set({ opened: [] });
  },
  flashedHere: false,
  setFlashedHere: (flashedHere) => set({ flashedHere }),
}));
