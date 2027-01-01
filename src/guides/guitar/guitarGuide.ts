import { finishSteps } from '../finish/finishSteps';
import { GuideSource, GuideStepSource } from '../types';
import {
  forGuitar,
  GuitarFamily,
  PinMappingTarget,
  GUITAR_TARGETS as T,
  targetProgress,
} from './guitarMappingUtils';
import { GuitarNeededNotice, GuitarPicker, useNeedsGuitar } from './GuitarPicker';
import { IntroStep } from './steps/01_IntroStep';
import { FretsStep } from './steps/02_FretsStep';
import { StrumStep } from './steps/03_StrumStep';
import { WhammyStep } from './steps/04_WhammyStep';
import { PickupStep } from './steps/05_PickupStep';
import { TiltStep } from './steps/06_TiltStep';
import { NavStep } from './steps/07_NavStep';

// The steps' text and most of their content is the same for either guitar, and the rest goes by which
// one the guide is for
function guitarGuide(id: string, family: GuitarFamily): GuideSource {
  const step = (
    stepId: string,
    render: GuideStepSource['render'],
    ...targets: PinMappingTarget[]
  ): GuideStepSource => ({
    id: stepId,
    textKey: `guides.direct-pico-guitar.steps.${stepId}`,
    render: forGuitar(family, render),
    ...(targets.length && { progress: (state) => targetProgress(state, targets) }),
  });
  return {
    id,
    category: 'guitar',
    page: {
      header: forGuitar(family, GuitarPicker),
      useBlocked: () => useNeedsGuitar(family),
      notice: forGuitar(family, GuitarNeededNotice),
    },
    steps: [
      step('intro', IntroStep),
      step('frets', FretsStep, T.FRET_GREEN, T.FRET_RED, T.FRET_YELLOW, T.FRET_BLUE, T.FRET_ORANGE),
      step('strum', StrumStep, T.STRUM_UP, T.STRUM_DOWN),
      step('whammy', WhammyStep, T.WHAMMY),
      // Only Rock Band guitars have a pickup selector
      ...(family === 'rb' ? [step('pickup', PickupStep, T.PICKUP_SELECTOR)] : []),
      step('tilt', TiltStep, T.TILT),
      step('nav', NavStep, T.START, T.SELECT),
      ...finishSteps(id, { ownProfile: true }),
    ],
  };
}

export const GH_GUITAR_GUIDE = guitarGuide('direct-gh-guitar', 'gh');
export const RB_GUITAR_GUIDE = guitarGuide('direct-rb-guitar', 'rb');
