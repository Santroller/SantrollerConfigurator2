import React from 'react';
import { BUILDS } from '../setup/builds';
import { GuideStepSource } from '../types';
import { ExtrasStep } from './extrasStep';
import { GamesStep } from './gamesStep';
import { HostDevicesStep } from './hostDevicesStep';
import { TestStep } from './testStep';
import { finishTextKey } from './text';

// The steps that end a build guide: a profile for
// each kind of controller plugged into it, games for its guitars and drums, trying out the
// profiles, then what else can go on top. The guide can pass a check of its own hardware for the test step to show.
// ownProfile is for a guide that already knows which profile it's about.
export function finishSteps(
  build: string,
  { check, ownProfile }: { check?: React.ComponentType; ownProfile?: boolean } = {}
): GuideStepSource[] {
  const { plugIn, instrument } = BUILDS[build] ?? {};
  return [
    ...(plugIn
      ? [
          {
            id: 'hostDevices',
            textKey: finishTextKey('hostDevices'),
            // It adds the profiles to the controller, so there is nothing to pick without one
            visible: ({ connected }) => connected,
            render: () => React.createElement(HostDevicesStep, { plugIn }),
          } satisfies GuideStepSource,
        ]
      : []),
    // Controllers plugged in can be guitars or drums too, which the games step finds in the profiles
    ...(instrument || plugIn
      ? [
          {
            id: 'games',
            textKey: finishTextKey('games'),
            // It sets up profiles on the controller, so there is nothing to pick without one
            visible: ({ connected }) => connected,
            render: GamesStep,
          } satisfies GuideStepSource,
        ]
      : []),
    {
      id: 'test',
      textKey: finishTextKey('test'),
      // Without a controller there is nothing to test
      visible: ({ connected }) => connected,
      render: () => React.createElement(TestStep, { check, ownProfile }),
    },
    {
      id: 'extras',
      textKey: finishTextKey('extras'),
      render: () => React.createElement(ExtrasStep, { build }),
    },
  ];
}
