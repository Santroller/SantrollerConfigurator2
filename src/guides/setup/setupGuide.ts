import { TestStep } from '../finish/testStep';
import { finishTextKey } from '../finish/text';
import { GuideSource, GuideStepSource } from '../types';
import { YourProfilesStep } from './assignmentsSteps';
import {
  SetupBuildStep,
  SetupConnectStep,
  SetupDevicesStep,
  SetupExportStep,
  SetupExtrasStep,
  SetupFlashStep,
  SetupImportStep,
  SetupOverviewStep,
  SetupProfileStep,
  SetupSaveStep,
  SetupStandbyStep,
  SetupWireStep,
} from './setupGuideSteps';
import { OTHER_BUILD, SetupBuild, SetupPath } from './setupPath';

// The setup guide's steps, by id. Their text is under guides.setup.steps.<id>
const STEPS: Record<string, GuideStepSource> = {
  overview: { id: 'overview', render: SetupOverviewStep },
  build: { id: 'build', render: SetupBuildStep },
  extras: { id: 'extras', render: SetupExtrasStep },
  export: { id: 'export', render: SetupExportStep },
  flash: { id: 'flash', render: SetupFlashStep },
  wire: { id: 'wire', render: SetupWireStep },
  connect: { id: 'connect', render: SetupConnectStep },
  import: { id: 'import', render: SetupImportStep },
  devices: { id: 'devices', render: SetupDevicesStep },
  profile: { id: 'profile', render: SetupProfileStep },
  // The same test step the build guides end with, for controllers set up without one
  test: { id: 'test', textKey: finishTextKey('test'), render: TestStep },
  yourProfiles: { id: 'yourProfiles', render: YourProfilesStep },
  standby: { id: 'standby', render: SetupStandbyStep },
  save: { id: 'save', render: SetupSaveStep },
};

// The layout, devices, profiles and how profiles are picked are explained in the Using Santroller 2
// guide, which the overview points to.
// A controller coming from Santroller 1 is already wired, and its devices and profiles come from
// the import rather than being set up by hand. A fresh one connects first, so a build guide can
// test as it goes. Those open as pages of their own from the build step and lead back to the extras
// step. It only wires up and adds devices by hand when it isn't one of the builds.
function pathSteps(path: SetupPath, build: SetupBuild | null): string[] {
  if (path === 'santroller1') {
    return [
      'overview',
      'export',
      'flash',
      'connect',
      'import',
      'test',
      'yourProfiles',
      'standby',
      'save',
    ];
  }
  const guided = build != null && build !== OTHER_BUILD;
  return [
    'overview',
    'flash',
    'connect',
    'build',
    // A build guide covers these, ending with trying its profiles out
    ...(guided ? [] : ['wire', 'devices', 'profile']),
    'extras',
    ...(guided ? [] : ['test']),
    'yourProfiles',
    'standby',
    'save',
  ];
}

// Steps the desktop app has already done when it flashed the controller itself. The import step
// stays, as it shows what didn't come over exactly and can bring in other exported files.
const FLASHED_HERE_SKIPS = ['export', 'flash', 'connect'];

// Shown on the Setup a new device page rather than in the build guide catalog
export function getSetupGuide(
  path: SetupPath,
  build: SetupBuild | null,
  flashedHere = false
): GuideSource {
  return {
    id: 'setup',
    category: 'mods',
    steps: pathSteps(path, build)
      .filter((id) => !flashedHere || !FLASHED_HERE_SKIPS.includes(id))
      .map((id) => STEPS[id]),
  };
}
