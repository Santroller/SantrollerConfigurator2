import { useMemo } from 'react';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { useGuideChoices } from './guideChoices';
import { GuideDefinition } from './types';

/**
 * The guide without the steps that don't apply to this build, updating as the choices they
 * depend on change. Steps that only work on a connected controller are left out until there is one.
 */
export function useVisibleSteps(guide: GuideDefinition): GuideDefinition {
  const connected = useConfigStore((state) => state.connected);
  const profiles = useConfigStore((state) => (state.connected ? state.config.profiles : undefined));
  const choices = useGuideChoices((state) => state.choices);
  return useMemo(() => {
    const context = { connected, profiles, choices };
    const steps = guide.steps.filter((step) => step.visible?.(context) ?? true);
    return steps.length === guide.steps.length ? guide : { ...guide, steps };
  }, [guide, connected, profiles, choices]);
}
