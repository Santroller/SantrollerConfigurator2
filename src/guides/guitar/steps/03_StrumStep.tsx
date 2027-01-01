import React from 'react';
import { useTranslation } from 'react-i18next';
import { Box, List, SimpleGrid, Stack, Text } from '@mantine/core';
import { GuideChoice } from '@/guides/components/GuideChoice';
import { GuidePhoto } from '@/guides/components/GuidePhoto';
import { LivePins } from '@/guides/components/LiveInputs';
import { LiveSteps } from '@/guides/components/LiveSteps';
import { MoreDetail } from '@/guides/components/MoreDetail';
import { StepWorkbench } from '@/guides/components/StepWorkbench';
import { GuideStepProps } from '@/guides/types';
import { IMAGE_ALT } from '../../wiringText';
import { GUITAR_TARGETS } from '../guitarMappingUtils';

const S = 'guides.direct-pico-guitar.steps.strum';
const STRUM_UP_PIN = 7;
const STRUM_DOWN_PIN = 8;

export type StrumWiringMode = 'direct' | 'trace_cut';

export function StrumStep(props: GuideStepProps) {
  const { t } = useTranslation();

  const [wiringMode, setWiringMode] = React.useState<StrumWiringMode>(() => {
    const saved = localStorage.getItem('santroller_guitar_strum_mode');
    if (saved === 'direct' || saved === 'trace_cut') {
      return saved;
    }
    return 'direct';
  });

  const handleModeChange = (mode: StrumWiringMode) => {
    setWiringMode(mode);
    localStorage.setItem('santroller_guitar_strum_mode', mode);
  };

  const guideContent = (
    <Stack gap="md">
      <GuideChoice
        label={t(`${S}.wiringMethodLabel`)}
        options={[
          { label: t(`${S}.methodDirect`), value: 'direct' },
          { label: t(`${S}.methodTraceCut`), value: 'trace_cut' },
        ]}
        value={wiringMode}
        onChange={handleModeChange}
        hint={t(`${S}.methodHint.${wiringMode}`)}
      />

      <LiveSteps>
        {wiringMode === 'trace_cut' && (
          <List.Item>
            {t(`${S}.stepCut`)}
            <Box my={6}>
              <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
                <GuidePhoto
                  src="/guides/guitar/wii-strum.jpg"
                  alt={t(`${IMAGE_ALT}.wiiStrumPcb`)}
                  caption={t(`${S}.strumPcbCaption`)}
                />
                <GuidePhoto
                  src="/guides/guitar/trace cuts.jpg"
                  alt={t(`${IMAGE_ALT}.traceCuts`)}
                  caption={t(`${S}.cutTraceCaption`)}
                />
              </SimpleGrid>
            </Box>
          </List.Item>
        )}
        {wiringMode === 'trace_cut' && <List.Item>{t(`${S}.stepCheckCut`)}</List.Item>}
        <List.Item>{t(`${S}.stepGround`)}</List.Item>
        <List.Item>
          {t(`${S}.stepSignals`)}
          <LivePins
            pins={[
              {
                label: t(`${S}.strumUpLabel`),
                target: GUITAR_TARGETS.STRUM_UP,
                color: 'cyan',
                pin: STRUM_UP_PIN,
              },
              {
                label: t(`${S}.strumDownLabel`),
                target: GUITAR_TARGETS.STRUM_DOWN,
                color: 'indigo',
                pin: STRUM_DOWN_PIN,
              },
            ]}
          />
        </List.Item>
      </LiveSteps>

      <MoreDetail>
        <Text size="sm">{t(`${S}.detailDebounce`)}</Text>
        <Text size="sm">{t(`${S}.detailWrongWay`)}</Text>
      </MoreDetail>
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
