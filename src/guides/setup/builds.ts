import { CONSOLE_AUTH_LINK } from '../usb/usbHostUtils';

// The Add Profiles page on its kinds of controller, rather than the builds it starts with when there
// are no profiles
export const PICK_CONTROLLERS = '/profiles/new?pick=controllers';

// How controllers connect to a build: over USB, MIDI, Bluetooth or through an adapter
export type PlugIn = 'usb' | 'midi' | 'wii' | 'ps2' | 'bluetooth' | 'xbox360rf';

// Build guides that make a whole controller, and are what a controller without profiles starts from.
// wired: the controller only uses the board's own pins, so its profile claims them, letting a
//   second such profile (Bluetooth, a keyboard layout) take turns with it
// instrument: a guitar or drums, so its guide asks which games it's for and sets up Fortnite Festival
// plugIn: controllers plug into it, over USB, MIDI or an adapter, so its guide asks which ones and
//   makes a profile for each
interface Build {
  wired: boolean;
  instrument?: 'guitar' | 'drums';
  plugIn?: PlugIn;
}

const DIRECT_GUITAR: Build = {
  wired: true,
  instrument: 'guitar',
};

export const BUILDS: Record<string, Build> = {
  'direct-gh-guitar': DIRECT_GUITAR,
  'direct-rb-guitar': DIRECT_GUITAR,
  'wii-adapter': {
    wired: false,
    instrument: 'guitar',
    plugIn: 'wii',
  },
  'ps2-adapter': {
    wired: false,
    instrument: 'guitar',
    plugIn: 'ps2',
  },
  'usb-host': { wired: false, plugIn: 'usb' },
  'bt-receiver': { wired: false, plugIn: 'bluetooth' },
  'xbox360-rf': { wired: false, plugIn: 'xbox360rf' },
  'drum-kit': { wired: true, instrument: 'drums' },
  'wt-drums': { wired: true, instrument: 'drums' },
  'bh-drums': { wired: false, instrument: 'drums' },
  'midi-din': { wired: false, instrument: 'drums', plugIn: 'midi' },
  'dj-turntable': { wired: true },
};

export const MAIN_BUILDS = Object.keys(BUILDS);

// Parts that go on top of a build, whose guides each build guide ends by linking to
export const EXTRAS = ['wireless', 'console-auth', 'xbox-auth-chip', 'rgb-leds', 'console-output'];

export const hasUsbPort = (build: string) => BUILDS[build]?.plugIn === 'usb';

// The guide page for an extra
export function extraLink(extra: string, build: string): string {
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

// The build guide an extra's guide was opened from, which it leads back to. It's in the URL, so it
// lasts through a reload, and a guide opened from anywhere else doesn't have it.
const FROM_PARAM = 'from';

export function fromBuild(link: string, build: string): string {
  return `${link}${link.includes('?') ? '&' : '?'}${FROM_PARAM}=${build}`;
}

export function returnBuild(params: URLSearchParams): string | undefined {
  return MAIN_BUILDS.find((build) => build === params.get(FROM_PARAM));
}

// Bluetooth output isn't offered on a Bluetooth receiver, as its radio is already busy with the
// controllers
export function extrasFor(build: string) {
  return EXTRAS.filter((extra) => !(extra === 'wireless' && build === 'bt-receiver'));
}
