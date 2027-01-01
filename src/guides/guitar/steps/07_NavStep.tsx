import React from 'react';
import { useTranslation } from 'react-i18next';
import { Box, List, SimpleGrid, Stack } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideChoice } from '@/guides/components/GuideChoice';
import { GuidePhoto } from '@/guides/components/GuidePhoto';
import { LivePins } from '@/guides/components/LiveInputs';
import { LiveSteps } from '@/guides/components/LiveSteps';
import { StepWorkbench } from '@/guides/components/StepWorkbench';
import { GuideStepProps } from '@/guides/types';
import { IMAGE_ALT } from '../../wiringText';
import { getTargetPin, GUITAR_TARGETS } from '../guitarMappingUtils';
import { HomeCombo } from '../HomeCombo';

const S = 'guides.direct-pico-guitar.steps.nav';
const START_PIN = 9;
const SELECT_PIN = 10;

export function NavStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const homeWired = useConfigStore((state) => getTargetPin(state, GUITAR_TARGETS.GUIDE) >= 0);
  // Opens on the kind it already has, which isn't known until there's a controller
  const [picked, setHome] = React.useState<'combo' | 'button'>();
  const home = picked ?? (homeWired ? 'button' : 'combo');

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepGround`)}
          <Box my={6}>
            <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
              <GuidePhoto
                src="/guides/guitar/360startselect.jpg"
                alt={t(`${IMAGE_ALT}.xbox360StartSelect`)}
                caption={t(`${S}.x360Caption`)}
              />
              <GuidePhoto
                src="/guides/guitar/wiiLPstartselect.jpg"
                alt={t(`${IMAGE_ALT}.wiiLesPaulStartSelect`)}
                caption={t(`${S}.wiiCaption`)}
              />
            </SimpleGrid>
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepSignals`)}
          <LivePins
            pins={[
              {
                label: t(`${S}.startLabel`),
                target: GUITAR_TARGETS.START,
                color: 'cyan',
                pin: START_PIN,
              },
              {
                label: t(`${S}.selectLabel`),
                target: GUITAR_TARGETS.SELECT,
                color: 'indigo',
                pin: SELECT_PIN,
              },
            ]}
          />
        </List.Item>
        <List.Item>
          <GuideChoice
            label={t(`${S}.homeChoice`)}
            options={[
              { label: t(`${S}.homeKinds.combo`), value: 'combo' },
              { label: t(`${S}.homeKinds.button`), value: 'button' },
            ]}
            value={home}
            onChange={setHome}
            hint={t(`${S}.homeHint.${home}`)}
          />
          <Box my="xs">
            {home === 'combo' ? (
              <HomeCombo />
            ) : (
              <LivePins
                hint={t('guides.live.pinHint')}
                pins={[{ label: t(`${S}.homeLabel`), target: GUITAR_TARGETS.GUIDE, color: 'blue' }]}
              />
            )}
          </Box>
        </List.Item>
      </LiveSteps>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      live
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}
