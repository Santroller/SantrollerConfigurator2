import i18next from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import '@/i18n/config';

import { GUIDE_REGISTRY } from '@/guides/registry';
import { CONSOLE_GROUPS, LINKS, OLD_TABS } from './consoles';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const K = 'compatibility';
const consoles = CONSOLE_GROUPS.flatMap((group) => group.consoles);

describe('console compatibility', () => {
  it('has all its text', () => {
    const keys = [
      ...CONSOLE_GROUPS.map(({ id }) => `${K}.groups.${id}`),
      ...consoles.map(({ id }) => `${K}.consoles.${id}`),
      ...Object.keys(LINKS).map((id) => `${K}.links.${id}`),
      ...consoles.flatMap(({ entries }) =>
        entries.flatMap(({ id }) =>
          ['games', 'use', 'connect'].map((part) => `${K}.entries.${id}.${part}`)
        )
      ),
    ];
    expect(keys.filter((key) => !i18next.exists(key))).toEqual([]);
  });

  it('describes nothing that no console shows', () => {
    const entries = i18next.t(`${K}.entries`, { returnObjects: true }) as object;
    const shown = new Set(consoles.flatMap((each) => each.entries.map(({ id }) => id)));
    expect(Object.keys(entries).filter((id) => !shown.has(id))).toEqual([]);
  });

  it.each([...Object.values(LINKS), ...Object.values(OLD_TABS)])('%s is a guide', (link) => {
    const { pathname, searchParams } = new URL(link, 'http://localhost');
    const guide = GUIDE_REGISTRY[pathname.replace('/guides/', '')];
    const step = searchParams.get('step');
    expect(guide).toBeDefined();
    expect(step == null || guide.steps.some(({ id }) => id === step)).toBe(true);
  });
});
