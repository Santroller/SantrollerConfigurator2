import React from 'react';
import type { proto } from '@/components/SettingsContext/config';
import type { ConfigState } from '@/components/SettingsContext/SettingsContext';

export interface GuideStepProps {
  onNext?: () => void;
  onPrevious?: () => void;
  isFirstStep?: boolean;
  isLastStep?: boolean;
  // Somewhere that saves in its own way, like the setup guide, which has a step for it
  nested?: boolean;
}

// How many of a part's inputs are assigned, and whether those that are all have a pin of their own
// rather than being read from something like a neck
export interface GuideProgress {
  done: number;
  total: number;
  pins: boolean;
}

// A step as a guide defines it. Its text comes from the translations, under
// guides.<guide id>.steps.<step id>
export interface GuideStepSource {
  id: string;
  render: React.ComponentType<GuideStepProps>;
  // Where its text is instead, for a step shared between guides
  textKey?: string;
  // Leave out to always show it. Otherwise, whether it applies to this build
  visible?: (context: GuideContext) => boolean;
  // For a part that sets something up, how much of it the current profile has
  progress?: (state: ConfigState) => GuideProgress;
  // For a part that turns on a driver, whether it's on, going by what's been picked in the guide
  driver?: (state: ConfigState, choices: GuideContext['choices']) => boolean;
}

// What a step's visibility can depend on
export interface GuideContext {
  // False only on a build guide opened without a controller, where steps that do nothing but use
  // one are left out.
  connected: boolean;
  // The connected controller's profiles. Left out without a controller.
  profiles?: proto.IProfile[] | null;
  // Choices made on the guide's own steps, by key (see guideChoices)
  choices: Readonly<Record<string, string>>;
}

export interface GuideStep extends GuideStepSource {
  title: string;
  shortTitle: string;
  description: string;
}

// basics: explains the configurator rather than a build, and isn't listed in the catalog
export type GuideCategory = 'basics' | 'guitar' | 'drums' | 'adapters' | 'turntable' | 'mods';

// A guide as it's defined. Its text comes from the translations, under guides.<id>
export interface GuideSource {
  id: string;
  category: GuideCategory;
  steps: GuideStepSource[];
  // There's nothing in it to set up, so it doesn't ask for a controller
  readingOnly?: boolean;
  // Shown as one page with a section for each step, rather than a step at a time. Going to the next
  // section doesn't set anything up.
  page?: {
    // What every section depends on, shown above them
    header: React.ComponentType;
    // Whether the sections' controls are greyed out until what the notice asks for is done
    useBlocked: () => boolean;
    notice: React.ComponentType;
  };
}

// A guide with its text filled in from the translations
export interface GuideDefinition extends Omit<GuideSource, 'steps'> {
  title: string;
  subtitle: string;
  description: string;
  estimatedTime: string;
  steps: GuideStep[];
}
