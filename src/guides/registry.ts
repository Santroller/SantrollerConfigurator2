import { useMemo } from 'react';
import i18next, { type TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { PS2_ADAPTER_GUIDE } from './adapters/ps2AdapterGuide';
import { WII_ADAPTER_GUITAR_GUIDE } from './adapters/wiiAdapterGuide';
import { USING_SANTROLLER_GUIDE } from './basics/usingSantrollerGuide';
import { BH_DRUM_GUIDE } from './bhdrums/bhDrumGuide';
import { BT_RECEIVER_GUIDE } from './btreceiver/btReceiverGuide';
import { CONSOLE_OUTPUT_GUIDE } from './consoleout/consoleOutputGuide';
import {
  CONSOLE_AUTH_GUIDE,
  FESTIVAL_GUIDE,
  PS2_PADEMU_GUIDE,
  RPCS3_GUIDE,
  WII_BLUETOOTH_GUIDE,
  WII_BRAINSLUG_GUIDE,
} from './consoles/consoleGuides';
import { DRUM_KIT_GUIDE } from './drums/drumGuide';
import { GH_GUITAR_GUIDE, RB_GUITAR_GUIDE } from './guitar/guitarGuide';
import { INLINE_LED_GUIDE } from './inlineleds/inlineLedGuide';
import { INPUT_BEHAVIOR_GUIDE } from './inputs/inputBehaviorGuide';
import { RGB_LED_GUIDE } from './leds/ledGuide';
import { MIDI_DIN_GUIDE } from './mididin/midiDinGuide';
import { PERIPHERAL_PICO_GUIDE } from './peripheral/peripheralGuide';
import { DJ_TURNTABLE_GUIDE } from './turntable/turntableGuide';
import { GuideCategory, GuideDefinition, GuideSource } from './types';
import { USB_HOST_GUIDE } from './usb/usbHostGuide';
import { USB_HUB_GUIDE } from './usbhub/usbHubGuide';
import { WIRELESS_GUIDE } from './wireless/wirelessGuide';
import { WT_DRUM_GUIDE } from './wtdrums/wtDrumGuide';
import { XBOX360_RF_GUIDE } from './xbox360rf/xbox360RfGuide';
import { XBOX_AUTH_GUIDE } from './xboxauth/xboxAuthGuide';

export const GUIDE_REGISTRY: Record<string, GuideSource> = {
  [GH_GUITAR_GUIDE.id]: GH_GUITAR_GUIDE,
  [RB_GUITAR_GUIDE.id]: RB_GUITAR_GUIDE,
  [WII_ADAPTER_GUITAR_GUIDE.id]: WII_ADAPTER_GUITAR_GUIDE,
  [PS2_ADAPTER_GUIDE.id]: PS2_ADAPTER_GUIDE,
  [DRUM_KIT_GUIDE.id]: DRUM_KIT_GUIDE,
  [BH_DRUM_GUIDE.id]: BH_DRUM_GUIDE,
  [WT_DRUM_GUIDE.id]: WT_DRUM_GUIDE,
  [MIDI_DIN_GUIDE.id]: MIDI_DIN_GUIDE,
  [DJ_TURNTABLE_GUIDE.id]: DJ_TURNTABLE_GUIDE,
  [USB_HOST_GUIDE.id]: USB_HOST_GUIDE,
  [USB_HUB_GUIDE.id]: USB_HUB_GUIDE,
  [BT_RECEIVER_GUIDE.id]: BT_RECEIVER_GUIDE,
  [CONSOLE_OUTPUT_GUIDE.id]: CONSOLE_OUTPUT_GUIDE,
  [RGB_LED_GUIDE.id]: RGB_LED_GUIDE,
  [INLINE_LED_GUIDE.id]: INLINE_LED_GUIDE,
  [PERIPHERAL_PICO_GUIDE.id]: PERIPHERAL_PICO_GUIDE,
  [WIRELESS_GUIDE.id]: WIRELESS_GUIDE,
  [XBOX360_RF_GUIDE.id]: XBOX360_RF_GUIDE,
  [XBOX_AUTH_GUIDE.id]: XBOX_AUTH_GUIDE,
  [CONSOLE_AUTH_GUIDE.id]: CONSOLE_AUTH_GUIDE,
  [FESTIVAL_GUIDE.id]: FESTIVAL_GUIDE,
  [WII_BLUETOOTH_GUIDE.id]: WII_BLUETOOTH_GUIDE,
  [WII_BRAINSLUG_GUIDE.id]: WII_BRAINSLUG_GUIDE,
  [PS2_PADEMU_GUIDE.id]: PS2_PADEMU_GUIDE,
  [RPCS3_GUIDE.id]: RPCS3_GUIDE,
};

// Guides opened from elsewhere in the app rather than listed in the build guide catalog
export const CONTEXTUAL_GUIDE_REGISTRY: Record<string, GuideSource> = {
  [USING_SANTROLLER_GUIDE.id]: USING_SANTROLLER_GUIDE,
  [INPUT_BEHAVIOR_GUIDE.id]: INPUT_BEHAVIOR_GUIDE,
};

export interface CategoryInfo {
  id: GuideCategory | 'all';
  label: string;
  description: string;
}

export const GUIDE_CATEGORIES: CategoryInfo[] = [
  { id: 'all', label: 'All Guides', description: 'Browse all available build guides' },
  {
    id: 'guitar',
    label: 'Guitars',
    description: 'Rewire or mod Guitar Hero and Rock Band guitars',
  },
  { id: 'adapters', label: 'Adapters', description: 'Wii, PS2, and USB host adapters' },
  { id: 'drums', label: 'Drums', description: 'E-drum MIDI setup and piezo triggers' },
  { id: 'turntable', label: 'DJ Hero', description: 'DJ Hero turntable conversions' },
  {
    id: 'mods',
    label: 'LEDs & Mods',
    description: 'WS2812B addressable LEDs and custom peripherals',
  },
  {
    id: 'consoles',
    label: 'Consoles & Games',
    description: 'Get a console, emulator or game to take your controller',
  },
];

export function getGuideCategories(t?: TFunction): CategoryInfo[] {
  const translate = t ?? i18next.t.bind(i18next);
  return GUIDE_CATEGORIES.map((c) => ({
    id: c.id,
    label: String(translate(`guides.categories.${c.id}`, c.label)),
    description: String(translate(`guides.categoryDescriptions.${c.id}`, c.description)),
  }));
}

export function useGuideCategories(): CategoryInfo[] {
  const { t } = useTranslation();
  return useMemo(() => getGuideCategories(t), [t]);
}

export function getLocalizedGuide(guide: GuideSource, t?: TFunction): GuideDefinition {
  const translate = t ?? i18next.t.bind(i18next);
  const text = (key: string) => String(translate(`guides.${guide.id}.${key}`));
  return {
    ...guide,
    title: text('title'),
    subtitle: text('subtitle'),
    description: text('description'),
    estimatedTime: text('estimatedTime'),
    steps: guide.steps.map((step) => {
      const key = step.textKey ?? `guides.${guide.id}.steps.${step.id}`;
      return {
        ...step,
        title: String(translate(`${key}.title`)),
        shortTitle: String(translate(`${key}.shortTitle`)),
        description: String(translate(`${key}.description`)),
      };
    }),
  };
}

export function getAllGuides(t?: TFunction): GuideDefinition[] {
  return Object.values(GUIDE_REGISTRY).map((g) => getLocalizedGuide(g, t));
}

export function useAllGuides(): GuideDefinition[] {
  const { t } = useTranslation();
  return useMemo(() => getAllGuides(t), [t]);
}

export function getGuideById(id: string | undefined, t?: TFunction): GuideDefinition | undefined {
  if (!id) {
    return undefined;
  }
  const guide = GUIDE_REGISTRY[id] ?? CONTEXTUAL_GUIDE_REGISTRY[id];
  return guide ? getLocalizedGuide(guide, t) : undefined;
}

export function useGuideById(id: string | undefined): GuideDefinition | undefined {
  const { t } = useTranslation();
  return useMemo(() => getGuideById(id, t), [id, t]);
}

export function getGuidesByCategory(
  category: GuideCategory | 'all',
  t?: TFunction
): GuideDefinition[] {
  const all = getAllGuides(t);
  if (category === 'all') {
    return all;
  }
  return all.filter((g) => g.category === category);
}

export function useGuidesByCategory(category: GuideCategory | 'all'): GuideDefinition[] {
  const { t } = useTranslation();
  return useMemo(() => getGuidesByCategory(category, t), [category, t]);
}
