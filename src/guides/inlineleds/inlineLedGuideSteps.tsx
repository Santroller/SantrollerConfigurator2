import React from 'react';
import { useTranslation } from 'react-i18next';
import { Group, Image, Stack, Text, Title } from '@mantine/core';
import { GuideList } from '../components/GuideList';
import { StepWorkbench } from '../components/StepWorkbench';
import { GuideStepProps } from '../types';
import { IMAGE_ALT } from '../wiringText';
import { InlineLedSchematic } from './InlineLedSchematic';

const P = 'guides.inline-leds.steps.inline-wiring';

// The LEDs are switched by the frets themselves, so there's nothing to configure: reading only
export function InlineLedWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${P}.intro`)}</Text>

      <Title order={4}>{t('guides.common.suppliesTitle')}</Title>
      <GuideList iconColor="pink" items={t(`${P}.supplies`, { returnObjects: true })} />

      <Title order={4}>{t(`${P}.wiringTitle`)}</Title>
      <GuideList iconColor="pink" items={t(`${P}.wiringSteps`, { returnObjects: true })} />

      <Group grow align="start">
        <Stack gap={4}>
          <Image
            src="/guides/leds/inline-led.jpg"
            radius="md"
            alt={t(`${IMAGE_ALT}.inlineFretLeds`)}
          />
          <Text size="xs" c="dimmed" ta="center">
            {t(`${P}.photoCaption`)}
          </Text>
        </Stack>
        <Stack gap={4}>
          <InlineLedSchematic title={t(`${IMAGE_ALT}.inlineFretLedSchematic`)} />
          <Text size="xs" c="dimmed" ta="center">
            {t(`${P}.schematicCaption`)}
          </Text>
        </Stack>
      </Group>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${P}.title`)}
      badge={t(`${P}.badge`)}
      badgeColor="pink"
      description={t(`${P}.description`)}
      guideContent={guideContent}
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}
