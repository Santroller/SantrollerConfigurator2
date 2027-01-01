import { useTranslation } from 'react-i18next';
import { Box, List, Stack, Text } from '@mantine/core';
import { GuideChoice } from '@/guides/components/GuideChoice';
import { GuidePhoto } from '@/guides/components/GuidePhoto';
import { LivePins } from '@/guides/components/LiveInputs';
import { LiveSteps } from '@/guides/components/LiveSteps';
import { MoreDetail } from '@/guides/components/MoreDetail';
import { StepWorkbench } from '@/guides/components/StepWorkbench';
import { YdRp2040VrefNote } from '@/guides/components/YdRp2040VrefNote';
import { useGuideChoice } from '@/guides/guideChoices';
import { GuideStepProps } from '@/guides/types';
import { gpPin, IMAGE_ALT } from '../../wiringText';
import { GUITAR_TARGETS, useTargetPin } from '../guitarMappingUtils';

const S = 'guides.direct-pico-guitar.steps.whammy';
const WHAMMY_PIN = 26;

export function WhammyStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const whammyPin = useTargetPin(GUITAR_TARGETS.WHAMMY, WHAMMY_PIN);
  const [wires, setWires] = useGuideChoice<'three' | 'two'>('guitar-whammy', 'three');

  const guideContent = (
    <Stack gap="md">
      <GuideChoice
        label={t(`${S}.wiresLabel`)}
        options={[
          { label: t(`${S}.wires.three`), value: 'three' },
          { label: t(`${S}.wires.two`), value: 'two' },
        ]}
        value={wires}
        onChange={setWires}
        hint={t(`${S}.wiresHint.${wires}`)}
      />

      <LiveSteps>
        {wires === 'two' && (
          <List.Item>
            {t(`${S}.stepBridge`)}
            <Box my={6} maw={360}>
              <GuidePhoto
                src="/guides/guitar/2wirewhammy.jpg"
                alt={t(`${IMAGE_ALT}.whammy2Wire`)}
              />
            </Box>
          </List.Item>
        )}
        <List.Item>{t(`${S}.stepSignal`, { pin: gpPin(whammyPin) })}</List.Item>
        <List.Item>{t(`${S}.stepOuter`)}</List.Item>
        <List.Item>
          {t(`${S}.stepTest`)}
          <LivePins
            badges={false}
            hint={t('guides.live.moveHint')}
            pins={[
              {
                label: t(`${S}.whammyLabel`),
                target: GUITAR_TARGETS.WHAMMY,
                color: 'grape',
                pin: WHAMMY_PIN,
                analog: true,
              },
            ]}
          />
        </List.Item>
      </LiveSteps>

      <MoreDetail>
        <Text size="sm">{t(`${S}.detailDirection`)}</Text>
        <Text size="sm">{t(`${S}.detailAnalog`)}</Text>
        <YdRp2040VrefNote />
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
