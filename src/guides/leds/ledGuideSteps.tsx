import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, List, NumberInput, Stack, Text } from '@mantine/core';
import { InactivitySettings } from '@/components/Inputs/InactivitySettings';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideChoice } from '../components/GuideChoice';
import { GuideList } from '../components/GuideList';
import { LiveDriver } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { SaveAction } from '../finish/testStep';
import { GuideStepProps } from '../types';
import { gpPin, labelWithPin, WIRING } from '../wiringText';
import {
  addLedDevice,
  DEFAULT_LED_COUNT,
  findLedDevice,
  getLedChipType,
  isLedConfigured,
  LedChipType,
  ledPins,
  setLedChipType,
} from './ledUtils';

const P = 'guides.rgb-leds.steps';

// Supplies
export function LedIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.led-intro`;
  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <GuideList iconColor="pink" items={t(`${S}.supplies`, { returnObjects: true })} />
      <MoreDetail>
        <GuideList items={t(`${S}.details`, { returnObjects: true })} />
      </MoreDetail>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}

// Wiring the chain and turning it on
export function LedWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.led-wiring`;
  const device = useConfigStore(findLedDevice);
  const configured = useConfigStore(isLedConfigured);
  const [chosen, setChosen] = useState<LedChipType>(() => getLedChipType());
  // LEDs that are already set up fix the type; otherwise the picked type is remembered
  const chipType: LedChipType = device ? (device.apa102 ? 'apa102' : 'ws2812') : chosen;
  const [count, setCount] = useState(DEFAULT_LED_COUNT);
  const apa102 = chipType === 'apa102';
  const pins = ledPins(device);

  const guideContent = (
    <Stack gap="md">
      <GuideChoice
        label={t(`${S}.typeLabel`)}
        hint={t(`${S}.${device ? 'typeFixed' : `typeHint.${chipType}`}`)}
        value={chipType}
        disabled={device != null}
        onChange={(type) => {
          setChosen(type);
          setLedChipType(type);
        }}
        options={[
          { value: 'ws2812', label: 'WS2812B / NeoPixel' },
          { value: 'apa102', label: 'APA102 / SK9822 / DotStar' },
        ]}
      />

      <LiveSteps>
        <List.Item>
          {t(`${S}.stepWires`)}
          <Box my={6}>
            <WireTable
              heading={t(`${S}.thLedPin`)}
              rows={[
                { key: 'power', wire: '5V (VCC)', pin: labelWithPin('VBUS', 40) },
                { key: 'ground', wire: 'GND', pin: labelWithPin('GND', 38) },
                {
                  key: 'data',
                  wire: t(`${WIRING}.dataIn`, { id: apa102 ? 'DI' : 'DIN' }),
                  pin: gpPin(apa102 ? pins.mosi : pins.data),
                },
                ...(apa102
                  ? [
                      {
                        key: 'clock',
                        wire: t(`${WIRING}.clockIn`, { id: 'CI' }),
                        pin: gpPin(pins.sck),
                      },
                    ]
                  : []),
              ]}
            />
          </Box>
        </List.Item>
        <List.Item>{t(`${S}.stepChain.${chipType}`)}</List.Item>
        {!configured && (
          <List.Item>
            {t(`${S}.stepCount`)}
            <NumberInput
              my={6}
              maw={160}
              aria-label={t(`${S}.stepCount`)}
              min={1}
              max={255}
              value={count}
              onChange={(value) => setCount(Math.max(1, Math.min(255, Number(value) || 1)))}
            />
          </List.Item>
        )}
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            kind={chipType}
            showFound={false}
            label={t(`${S}.enable`)}
            activeLabel={t(`${S}.active`, {
              count: device?.apa102?.count ?? device?.ws2812?.count ?? count,
            })}
            active={configured}
            onEnable={() => addLedDevice(chipType, count)}
          />
        </List.Item>
      </LiveSteps>

      {apa102 && (
        <MoreDetail>
          <Text size="sm">{t(`${S}.detailApa102Pins`)}</Text>
        </MoreDetail>
      )}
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

// What the LEDs show, and when they go off
export function LedReviewStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.led-test`;
  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>{t(`${S}.stepColours`)}</List.Item>
        <List.Item>
          {t(`${S}.stepIdle`)}
          <Box my={6} maw={420}>
            <InactivitySettings ledOnly />
          </Box>
        </List.Item>
      </LiveSteps>
      <SaveAction />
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
