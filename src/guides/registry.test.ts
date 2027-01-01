import i18next from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import '@/i18n/config';

import { proto } from '@/components/SettingsContext/config';
import { CONTEXTUAL_GUIDE_REGISTRY, getAllGuides, getGuideById, GUIDE_REGISTRY } from './registry';
import { extraLink, extrasFor, fromBuild, MAIN_BUILDS, returnBuild } from './setup/builds';
import { GuideSource } from './types';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

// Guides only hold their structure, so every bit of text they show has to be in the translations
function missingKeys(guide: GuideSource) {
  const keys = [
    ...['title', 'subtitle', 'description', 'estimatedTime'].map(
      (key) => `guides.${guide.id}.${key}`
    ),
    ...guide.steps.flatMap((step) =>
      ['title', 'shortTitle', 'description'].map(
        (key) => `${step.textKey ?? `guides.${guide.id}.steps.${step.id}`}.${key}`
      )
    ),
  ];
  return keys.filter((key) => !i18next.exists(key));
}

describe('guide text', () => {
  it.each(
    [...Object.values(GUIDE_REGISTRY), ...Object.values(CONTEXTUAL_GUIDE_REGISTRY)].map((guide) => [
      guide.id,
      guide,
    ])
  )('%s has all its text', (_, guide) => {
    expect(missingKeys(guide)).toEqual([]);
  });

  it('opens input behavior help without listing it in the hardware catalog', () => {
    expect(getGuideById('input-behavior')?.title).toBe('Virtual Switches & Held Inputs');
    expect(getAllGuides().map((guide) => guide.id)).not.toContain('input-behavior');
  });

  it('build guides end with the shared steps that fit them', () => {
    const ending = (id: string) => GUIDE_REGISTRY[id].steps.slice(-4).map((step) => step.id);
    expect(ending('wii-adapter')).toEqual(['wii-tilt', 'games', 'test', 'extras']);
    expect(ending('direct-rb-guitar').slice(-3)).toEqual(['games', 'test', 'extras']);
    expect(ending('dj-turntable').slice(-3)).toEqual(['tt-base', 'test', 'extras']);
  });

  it('offers Wii tilt with a Wii guitar profile, or with no controller to go by', () => {
    const tilt = GUIDE_REGISTRY['wii-adapter'].steps.find(({ id }) => id === 'wii-tilt')!;
    const shown = (profiles?: proto.IProfile[]) =>
      tilt.visible!({ connected: profiles != null, profiles, choices: {} });
    const wii = (wiiExt: proto.WiiExtType) =>
      ({ assignments: [{ assignments: [{ wiiExt }] }] }) as proto.IProfile;
    expect(shown()).toBe(true);
    expect(shown([])).toBe(false);
    expect(shown([wii(proto.WiiExtType.WiiClassicController)])).toBe(false);
    expect(shown([wii(proto.WiiExtType.WiiGuitarHeroGuitar)])).toBe(true);
  });

  it('only the Rock Band guitar guide has a pickup selector', () => {
    const ids = (id: string) => GUIDE_REGISTRY[id].steps.map((step) => step.id);
    expect(ids('direct-gh-guitar')).not.toContain('pickup');
    expect(ids('direct-rb-guitar')).toContain('pickup');
  });

  it.each(MAIN_BUILDS)('links every extra of %s to a guide that leads back to it', (build) => {
    expect(GUIDE_REGISTRY[build].steps.at(-1)?.id).toBe('extras');
    for (const extra of extrasFor(build)) {
      const { pathname, searchParams } = new URL(
        fromBuild(extraLink(extra, build), build),
        'http://localhost'
      );
      const guide = GUIDE_REGISTRY[pathname.replace('/guides/', '')];
      const step = searchParams.get('step');
      expect(guide).toBeDefined();
      expect(step == null || guide.steps.some(({ id }) => id === step)).toBe(true);
      expect(returnBuild(searchParams)).toBe(build);
      expect(i18next.exists(`guides.finish.extras.${extra}.title`)).toBe(true);
    }
  });

  it('only leads back to a build guide when opened from one', () => {
    expect(returnBuild(new URLSearchParams('step=games'))).toBeUndefined();
    expect(returnBuild(new URLSearchParams('from=elsewhere'))).toBeUndefined();
  });
});
