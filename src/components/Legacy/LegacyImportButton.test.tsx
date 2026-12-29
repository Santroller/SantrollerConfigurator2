import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MantineProvider } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { needsUsbHostChoice } from './importLegacyConfig';
import { LegacyImportButton } from './LegacyImportButton';

// The store reads it as it's created
vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }));
vi.mock('./importLegacyConfig', async (original) => ({
  ...(await original<typeof import('./importLegacyConfig')>()),
  needsUsbHostChoice: vi.fn(),
}));

describe('LegacyImportButton', () => {
  let container: HTMLDivElement;
  let root: Root;
  const importLegacyConfig = vi.fn(async () => {});
  const original = useConfigStore.getState().importLegacyConfig;
  // jsdom's File can't be read
  const file = Object.assign(new File(['config'], 'guitar.picoconfig'), {
    arrayBuffer: async () => new ArrayBuffer(1),
  });

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    importLegacyConfig.mockClear();
    useConfigStore.setState({ importLegacyConfig });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(() =>
      root.render(
        <MantineProvider env="test">
          <LegacyImportButton />
        </MantineProvider>
      )
    );
  });

  afterEach(async () => {
    await act(() => root.unmount());
    container.remove();
    useConfigStore.setState({ importLegacyConfig: original });
    vi.unstubAllGlobals();
  });

  const pick = () =>
    act(async () => {
      const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  const importButton = () =>
    [...document.querySelectorAll<HTMLButtonElement>('[role=dialog] button')].at(-1)!;

  it('imports straight away when there is nothing to ask', async () => {
    vi.mocked(needsUsbHostChoice).mockReturnValue(false);
    await pick();
    expect(importLegacyConfig).toHaveBeenCalledExactlyOnceWith([file]);
  });

  it('waits for an answer before importing', async () => {
    vi.mocked(needsUsbHostChoice).mockReturnValue(true);
    await pick();
    expect(importLegacyConfig).not.toHaveBeenCalled();
    expect(importButton().disabled).toBe(true);
    await act(async () => document.querySelector<HTMLInputElement>('input[value=auth]')!.click());
    expect(importButton().disabled).toBe(false);
    await act(async () => importButton().click());
    expect(importLegacyConfig).toHaveBeenCalledExactlyOnceWith([file], { usbHostInputs: false });
  });
});
