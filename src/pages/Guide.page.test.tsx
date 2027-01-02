import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { initialConfig, useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuidePage } from './Guide.page';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});

// Only what the page itself does matters here, so none of what it shows is drawn
vi.mock('@/guides/components/GuideSections', () => ({ GuideSections: () => null }));
vi.mock('@/components/OldFirmwareAlert', () => ({ OldFirmwareAlert: () => null }));
vi.mock('@mantine/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mantine/core')>();
  const Nothing = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return {
    ...actual,
    Button: Nothing,
    Container: Nothing,
    Group: Nothing,
    Stack: Nothing,
    Text: Nothing,
    Title: Nothing,
  };
});

afterEach(() => useConfigStore.setState({ ...initialConfig }));

const polling = () => useConfigStore.getState().polling;

it('keeps inputs coming in while a guide is open, whatever stopped them', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useConfigStore.setState({ connected: true, writing: false, polling: false });
  const root = createRoot(document.createElement('div'));
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/guides/direct-gh-guitar']}>
        <Routes>
          <Route path="/guides/:guideId" element={<GuidePage />} />
        </Routes>
      </MemoryRouter>
    )
  );
  expect(polling()).toBe(true);

  // The sidebar's link to the guide that's already open
  await act(async () => useConfigStore.getState().pollInputs(false));
  expect(polling()).toBe(true);

  // A save keeps them stopped until it's done
  await act(async () => useConfigStore.setState({ writing: true, polling: false }));
  expect(polling()).toBe(false);
  await act(async () => useConfigStore.setState({ writing: false }));
  expect(polling()).toBe(true);

  await act(async () => root.unmount());
  expect(polling()).toBe(false);
});
