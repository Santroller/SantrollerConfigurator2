import i18next from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import '@/i18n/config';

import { GUIDE_REGISTRY } from '@/guides/registry';
import { HARDWARE_GROUPS, LEGACY_DOCS } from './hardware';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const K = 'supportedHardware';
const items = HARDWARE_GROUPS.flatMap((group) => group.items);

describe('supported hardware', () => {
  it('has all its text', () => {
    const keys = [
      ...HARDWARE_GROUPS.flatMap(({ id }) => [
        `${K}.groups.${id}.title`,
        `${K}.groups.${id}.description`,
      ]),
      ...items.flatMap(({ id }) =>
        ['name', 'short', 'description', 'details', 'connects'].map(
          (part) => `${K}.items.${id}.${part}`
        )
      ),
    ];
    expect(keys.filter((key) => !i18next.exists(key))).toEqual([]);
  });

  it('lists everything described, once', () => {
    const described = Object.keys(i18next.t(`${K}.items`, { returnObjects: true }));
    expect(items.map(({ id }) => id).sort()).toEqual(described.sort());
  });

  it('only links to guides that exist', () => {
    for (const { guide } of items) {
      if (!guide || guide === '/guides' || guide === LEGACY_DOCS) {
        continue;
      }
      const { pathname, searchParams } = new URL(guide, 'http://localhost');
      const found = GUIDE_REGISTRY[pathname.replace('/guides/', '')];
      const step = searchParams.get('step');
      expect(found, guide).toBeDefined();
      expect(step == null || found.steps.some(({ id }) => id === step), guide).toBe(true);
    }
  });
});
