import React from 'react';
import { useTranslation } from 'react-i18next';
import { Box, List, Stack, Text } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideChoice } from '@/guides/components/GuideChoice';
import { LiveDriver, LivePins, useGuideLive } from '@/guides/components/LiveInputs';
import { LiveReading } from '@/guides/components/LiveReading';
import { LiveSteps } from '@/guides/components/LiveSteps';
import { MoreDetail } from '@/guides/components/MoreDetail';
import { StepWorkbench } from '@/guides/components/StepWorkbench';
import { WireTable } from '@/guides/components/WireTable';
import { GuideStepProps } from '@/guides/types';
import { gpPin } from '../../wiringText';
import {
  configureAccelerometerTilt,
  getTargetAnalogValue,
  GUITAR_TARGETS,
  isAccelerometerTiltConfigured,
  useGuitarI2cPins,
  useTargetPin,
} from '../guitarMappingUtils';

const S = 'guides.direct-pico-guitar.steps.tilt';
const F = 'guides.direct-pico-guitar.steps.frets';
const TILT_PIN = 11;

export interface TiltStepProps extends GuideStepProps {
  // Shown first, for a build that needs a word on where the sensor goes
  note?: React.ReactNode;
  // What else is on the accelerometer's SDA / SCL pins, in place of the GH5 neck / MPR121 note
  i2cShared?: string;
}

export function TiltStep({ note, i2cShared, ...props }: TiltStepProps) {
  const { t } = useTranslation();
  const tiltPin = useTargetPin(GUITAR_TARGETS.TILT, TILT_PIN);
  const i2cPins = useGuitarI2cPins();
  const live = useGuideLive();
  const isAccelActive = useConfigStore(isAccelerometerTiltConfigured);
  const tiltValue = useConfigStore((s) =>
    isAccelActive ? getTargetAnalogValue(s, GUITAR_TARGETS.TILT) : 0
  );
  // Opens on the kind it already has, which isn't known until there's a controller
  const [picked, setKind] = React.useState<'digital' | 'i2c'>();
  const kind = picked ?? (isAccelActive ? 'i2c' : 'digital');

  const guideContent = (
    <Stack gap="md">
      {note}
      <GuideChoice
        label={t(`${S}.kindLabel`)}
        options={[
          { label: t(`${S}.kindDigital`), value: 'digital' },
          { label: t(`${S}.kindI2c`), value: 'i2c' },
        ]}
        value={kind}
        onChange={setKind}
        hint={t(`${S}.kindHint.${kind}`)}
      />

      {kind === 'digital' ? (
        <LiveSteps>
          <List.Item>{t(`${S}.stepGround`)}</List.Item>
          <List.Item>{t(`${S}.stepSignal`, { pin: gpPin(tiltPin) })}</List.Item>
          <List.Item>{t(`${S}.stepMount`)}</List.Item>
          <List.Item>
            {t(`${S}.stepTest`)}
            <LivePins
              badges={false}
              hint={t(`${S}.pinHint`)}
              pins={[
                {
                  label: t(`${S}.tiltLabel`),
                  target: GUITAR_TARGETS.TILT,
                  color: 'teal',
                  pin: TILT_PIN,
                },
              ]}
            />
          </List.Item>
        </LiveSteps>
      ) : (
        <LiveSteps>
          <List.Item>
            {t(`${S}.stepI2c`)}
            <Stack gap={4} mt={6}>
              <WireTable
                heading={t(`${S}.thAccelPin`)}
                rows={[
                  { key: 'vcc', wire: t(`${F}.neckVcc`), pin: t(`${F}.pin3v3`) },
                  { key: 'gnd', wire: t(`${F}.neckGnd`), pin: t(`${F}.pinGnd`) },
                  { key: 'sda', wire: t(`${F}.neckSda`), pin: i2cPins.sdaPin },
                  { key: 'scl', wire: t(`${F}.neckScl`), pin: i2cPins.sclPin },
                ]}
              />
              <Text size="xs" c="dimmed">
                {i2cShared ?? t(`${S}.i2cShared`)}
              </Text>
            </Stack>
          </List.Item>
          <List.Item>
            {t(`${S}.stepAccelDriver`)}
            <LiveDriver
              kind="accelerometer"
              label={t(`${S}.accelDriverBtn`)}
              activeLabel={t(`${S}.accelDriverActive`, i2cPins)}
              active={isAccelActive}
              onEnable={configureAccelerometerTilt}
            />
          </List.Item>
          <List.Item>
            {t(`${S}.stepAccelTest`)}
            {live && isAccelActive && (
              <Box my={6}>
                <LiveReading label={t('guides.liveAnalogValue')} value={tiltValue} color="teal" />
              </Box>
            )}
          </List.Item>
        </LiveSteps>
      )}

      <MoreDetail>
        {kind === 'digital' ? (
          <>
            <Text size="sm">{t(`${S}.detailSeries`)}</Text>
            <Text size="sm">{t(`${S}.detailInverted`)}</Text>
          </>
        ) : (
          <Text size="sm">{t(`${S}.detailAxis`)}</Text>
        )}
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
