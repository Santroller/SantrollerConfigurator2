import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MantineProvider } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const { initialConfig, useConfigStore } =
  await import('@/components/SettingsContext/SettingsContext');
const { LoadConfigButton } = await import('./LoadConfigButton');
await import('@/i18n/config');

const profile = (uid: number, name: string): proto.IProfile => ({
  opts: {
    uid,
    name,
    faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
    deviceToEmulate: proto.SubType.Gamepad,
    deviceSlotIdVersion: 3,
  },
});

describe('loading a config from a file', () => {
  let container: HTMLDivElement;
  let root: Root;
  const loadConfig = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    loadConfig.mockReset();
    useConfigStore.setState({
      ...initialConfig,
      config: proto.Config.create({ profiles: [profile(1, 'Mine')] }),
      loadConfig,
      saveConfig: () => Promise.resolve(false),
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(() => root.unmount());
    container.remove();
    useConfigStore.setState({ ...initialConfig });
  });

  async function pick(contents: string, canMerge = true) {
    await act(() =>
      root.render(
        <MantineProvider env="test">
          <LoadConfigButton canMerge={canMerge} />
        </MantineProvider>
      )
    );
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
    // jsdom's File can't be read
    const file = { name: 'config.json', text: () => Promise.resolve(contents) };
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });
  }
  const click = (element: Element | undefined) =>
    act(() => element!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  const button = (text: string) =>
    [...document.querySelectorAll('button')].find((x) => x.textContent === text);
  const exported = JSON.stringify({
    config: { profiles: [profile(1, 'Theirs'), profile(2, 'Other')] },
    aux: {},
  });

  it('adds the picked profiles to the current config', async () => {
    await pick(exported);
    await click(document.querySelector('input[value=merge]')!);
    await click(document.querySelector('input[type=checkbox][value="1"]')!);
    await click(button('Add 1 profile'));
    expect(loadConfig).not.toHaveBeenCalled();
    expect(useConfigStore.getState().config.profiles!.map((x) => x.opts.name)).toEqual([
      'Mine',
      'Theirs',
    ]);
  });

  it('can still replace the whole config', async () => {
    await pick(exported);
    expect(loadConfig).not.toHaveBeenCalled();
    await click(button('Replace config'));
    expect(loadConfig).toHaveBeenCalledOnce();
  });

  it('replaces it straight away when there is nothing to add to', async () => {
    await pick(exported, false);
    expect(loadConfig).toHaveBeenCalledOnce();
  });

  it('says when the file is not a config', async () => {
    await pick('nope');
    expect(document.body.textContent).toContain("Couldn't read this file");
  });
});
