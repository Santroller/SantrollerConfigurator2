import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proto } from './config';

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});

const { initialConfig, useConfigStore } = await import('./SettingsContext');

function report(...event: proto.IEvent[]) {
  const bytes = Uint8Array.from(proto.EventList.encodeDelimited({ event }).finish());
  useConfigStore.getState().onReport({
    reportId: proto.ReportId.ReportIdConfig,
    data: new DataView(bytes.buffer),
  } as HIDInputReportEvent);
}

const axisState = () => useConfigStore.getState().mappingStatus[0][0].state;

describe('live value reports', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useConfigStore.setState({
      ...initialConfig,
      polling: true,
      currentProfile: 0,
      mappingStatus: [{ 0: { state: 0, stateRaw: 0 } as never }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    useConfigStore.setState({ ...initialConfig });
  });

  it('are held and applied together, keeping the latest value', () => {
    report({ axis: { id: 0, state: 100, stateRaw: 100 } });
    report({ axis: { id: 0, state: 200, stateRaw: 200 } });
    expect(axisState()).toBe(0);
    vi.runAllTimers();
    expect(axisState()).toBe(200);
  });

  it('are applied before any other event that comes after them', () => {
    report({ axis: { id: 0, state: 300, stateRaw: 300 } });
    report({ console: { data: 'hi' } });
    expect(axisState()).toBe(300);
    expect(useConfigStore.getState().console).toBe('hi');
  });
});
