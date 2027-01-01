import React from 'react';
import { IconCheck } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Box, Button, Group, Stack, Text, Title } from '@mantine/core';
import { GuideList } from '@/guides/components/GuideList';
import { GuidePhoto } from '@/guides/components/GuidePhoto';
import { useGuideLive } from '@/guides/components/LiveInputs';
import { StepWorkbench } from '@/guides/components/StepWorkbench';
import { WireTable } from '@/guides/components/WireTable';
import { GuideStepProps } from '@/guides/types';
import { gpPin, IMAGE_ALT } from '../../wiringText';
import {
  applyRecommendedPinout,
  RECOMMENDED_PICO_PINOUT_GH,
  RECOMMENDED_PICO_PINOUT_RB,
  useGuitarFamily,
} from '../guitarMappingUtils';

const S = 'guides.direct-pico-guitar.steps.intro';

export function IntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const family = useGuitarFamily();
  const [applied, setApplied] = React.useState(false);
  const live = useGuideLive();

  const handleApplyRecommended = () => {
    applyRecommendedPinout(family);
    setApplied(true);
    setTimeout(() => setApplied(false), 2500);
  };

  const currentPinout = family === 'rb' ? RECOMMENDED_PICO_PINOUT_RB : RECOMMENDED_PICO_PINOUT_GH;

  const guideContent = (
    <Stack gap="md">
      <Box maw={560}>
        <GuidePhoto
          src="/guides/guitar/direct.jpg"
          alt={t(`${IMAGE_ALT}.guitarRewire`)}
          caption={t(`${S}.directRewireCaption`)}
        />
      </Box>

      <Title order={4}>{t('guides.common.suppliesTitle')}</Title>
      <GuideList iconColor="blue" items={t(`${S}.supplies`, { returnObjects: true })} />

      <div>
        <Title order={4}>{t(`${S}.standardPinout`)}</Title>
        <Text size="sm">{t(`${S}.pinoutDesc`)}</Text>
      </div>
      <Group gap="xs">
        <Button
          size="sm"
          color={applied ? 'teal' : undefined}
          leftSection={applied ? <IconCheck size={14} /> : undefined}
          onClick={handleApplyRecommended}
          disabled={!live}
        >
          {applied ? t(`${S}.pinoutApplied`) : t(`${S}.applyStandardPinout`)}
        </Button>
        <Text size="xs" c="dimmed">
          {t(`${S}.pinoutReplaces`)}
        </Text>
      </Group>
      <WireTable
        heading={t(`${S}.thInput`)}
        rows={currentPinout.map(({ labelKey, pin }) => ({
          key: labelKey,
          wire: t(`${S}.pinoutLabels.${labelKey}`),
          pin: gpPin(pin),
        }))}
      />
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
