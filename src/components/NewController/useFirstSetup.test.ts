import { describe, expect, it, vi } from 'vitest';
import { proto } from '@/components/SettingsContext/config';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});

const { initialConfig, useConfigStore } =
  await import('@/components/SettingsContext/SettingsContext');
const { needsFirstProfile } = await import('./useFirstSetup');

type State = ReturnType<typeof useConfigStore.getState>;
const needed = (change: Partial<State> = {}, profiles: proto.IProfile[] = []) =>
  needsFirstProfile({
    ...useConfigStore.getState(),
    ...initialConfig,
    connected: true,
    simpleMode: false,
    latest: true,
    config: proto.Config.create({ profiles }),
    ...change,
  } as State);

describe('whether a controller needs its first profile', () => {
  it('does without any, not counting standby lighting and the global profile', () => {
    const pinned = (opts: object) => ({ opts }) as proto.IProfile;
    expect(needed()).toBe(true);
    expect(needed({}, [pinned({ standbyLighting: {} }), pinned({ globalProfile: true })])).toBe(
      true
    );
    expect(needed({}, [pinned({ name: 'Guitar' })])).toBe(false);
  });

  it('leaves anything that has to be dealt with first alone', () => {
    expect(needed({ connected: false })).toBe(false);
    expect(needed({ simpleMode: true })).toBe(false);
    expect(needed({ hung: true })).toBe(false);
    expect(needed({ configLoadError: 'failed' })).toBe(false);
    expect(needed({ uf2Required: true })).toBe(false);
    expect(needed({ latest: false })).toBe(false);
    expect(needed({ latest: false, firmwareNewer: true })).toBe(true);
  });
});
