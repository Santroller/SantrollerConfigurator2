import { CONSOLE_AUTH_LINK } from '@/guides/usb/usbHostUtils';

// Everything that works with Santroller, grouped by what it's for. The text is in the translations,
// under supportedHardware.groups.<id> and supportedHardware.items.<id>.

export interface HardwareItem {
  id: string;
  // The guide that covers it, if there is one
  guide?: string;
}

export interface HardwareText {
  name: string;
  // What it's for, in the few words its row has space for
  short: string;
  description: string;
  details: string[];
  connects: string;
  // Something to know before buying or using it, and the few words that flag it on its row
  flag?: string;
  warning?: string;
}

const WIRELESS = '/guides/wireless';
const CONSOLE_OUTPUT = '/guides/console-output';
const USB_HOST = '/guides/usb-host';
const RECEIVER = '/guides/bt-receiver';
const RGB = '/guides/rgb-leds';
const DRUM_KIT = '/guides/drum-kit';

export const LEGACY_DOCS = 'https://legacy.santroller.com';

export const HARDWARE_GROUPS: { id: string; items: HardwareItem[] }[] = [
  {
    id: 'boards',
    items: [
      { id: 'pico_rp2040', guide: '/guides' },
      { id: 'pico2_rp2350', guide: '/guides' },
      { id: 'pico_w_wireless', guide: WIRELESS },
      { id: 'rp2040_derivatives' },
      { id: 'waveshare_rp2350_usb_a', guide: USB_HOST },
      { id: 'yd_rp2040' },
    ],
  },
  {
    id: 'controllers',
    items: [
      { id: 'bt_controllers', guide: RECEIVER },
      { id: 'usb_ps_controllers', guide: USB_HOST },
      { id: 'usb_ps3_instruments', guide: USB_HOST },
      { id: 'usb_modern_guitars', guide: USB_HOST },
      { id: 'usb_x360_wired', guide: USB_HOST },
      { id: 'usb_x360_wireless_receiver', guide: USB_HOST },
      { id: 'bus_xbox360_rf', guide: '/guides/xbox360-rf' },
      { id: 'usb_xone_series', guide: USB_HOST },
      { id: 'usb_xone_wireless_adapter', guide: USB_HOST },
      { id: 'usb_nintendo_devices', guide: USB_HOST },
      { id: 'rhythm_dance_pads', guide: USB_HOST },
      { id: 'rhythm_arcade', guide: USB_HOST },
      { id: 'usb_drawing_tablets', guide: USB_HOST },
      { id: 'usb_skylanders_portals', guide: USB_HOST },
      { id: 'usb_toy_portals', guide: USB_HOST },
      { id: 'usb_microphones', guide: USB_HOST },
      { id: 'usb_streamdeck', guide: USB_HOST },
      { id: 'usb_other_controllers', guide: USB_HOST },
      { id: 'usb_generic_hid', guide: USB_HOST },
    ],
  },
  {
    id: 'plugs',
    items: [
      { id: 'bus_wii_extension', guide: '/guides/wii-adapter' },
      { id: 'bus_ps2_controller', guide: '/guides/ps2-adapter' },
      { id: 'bus_snes_pad' },
      { id: 'bus_joybus' },
      { id: 'bus_midi', guide: '/guides/midi-din' },
    ],
  },
  {
    id: 'instruments',
    items: [
      { id: 'periph_gh5_neck', guide: '/guides/direct-gh-guitar?step=frets' },
      { id: 'periph_crkd_neck' },
      { id: 'periph_protar_neck' },
      { id: 'periph_crazy_guitar' },
      { id: 'periph_vtech_guitar' },
      { id: 'periph_wt_drum', guide: '/guides/wt-drums' },
      { id: 'periph_bh_drum', guide: '/guides/bh-drums' },
      { id: 'periph_crkd_drum' },
      { id: 'periph_djh_turntable', guide: '/guides/dj-turntable' },
      { id: 'periph_infinium_fader' },
    ],
  },
  {
    id: 'inputs',
    items: [
      { id: 'switches_mechanical', guide: '/guides' },
      { id: 'analog_whammy_joystick', guide: '/guides' },
      { id: 'sensors_tilt_imu', guide: '/guides' },
      { id: 'exp_mpr121', guide: '/guides/direct-gh-guitar?step=frets' },
      { id: 'exp_rotary_encoder' },
      { id: 'exp_multiplexer', guide: DRUM_KIT },
      { id: 'exp_ads1115', guide: DRUM_KIT },
      { id: 'exp_matrix_switch_network' },
      { id: 'periph_secondary_pico', guide: '/guides/peripheral-pico' },
    ],
  },
  {
    id: 'lights',
    items: [
      { id: 'led_addressable_rgb', guide: RGB },
      { id: 'led_apa102', guide: RGB },
      { id: 'led_discrete', guide: '/guides/inline-leds' },
      { id: 'led_stp16cpc' },
      { id: 'led_dmx512' },
      { id: 'led_mono_display' },
    ],
  },
  {
    id: 'wireless',
    items: [
      { id: 'bt_csr8510', guide: RECEIVER },
      { id: 'bt_broadcom_bcm', guide: RECEIVER },
      { id: 'pwr_adc_battery', guide: WIRELESS },
      { id: 'pwr_max1704x', guide: WIRELESS },
      { id: 'pwr_management_sleep', guide: WIRELESS },
    ],
  },
  {
    id: 'consoles',
    items: [
      { id: 'auth_security_dongles', guide: CONSOLE_AUTH_LINK },
      { id: 'auth_xone_harvested', guide: '/guides/xbox-auth' },
      { id: 'bus_wii_emulation', guide: CONSOLE_OUTPUT },
      { id: 'bus_ps2_emulation', guide: CONSOLE_OUTPUT },
      { id: 'bus_snes_emulation' },
      { id: 'bus_joybus_emulation' },
    ],
  },
  {
    // Kept apart and last, as they can't run Santroller 2
    id: 'arduino',
    items: [
      { id: 'mcu_legacy_promicro', guide: LEGACY_DOCS },
      { id: 'mcu_legacy_uno_mega', guide: LEGACY_DOCS },
    ],
  },
];
