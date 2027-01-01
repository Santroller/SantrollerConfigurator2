import { IconAlertTriangle, IconDisc } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Badge, Box, List, Paper, SimpleGrid, Stack, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { LiveAxis, LiveButtons, LiveInput } from '../adapters/adapterLiveStatus';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import {
  DriverSettings,
  LiveDriver,
  LiveOnly,
  LivePin,
  LivePins,
  useGuideLive,
} from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { GuideStepProps } from '../types';
import { gpPin, labelWithPin } from '../wiringText';
import {
  addPlatter,
  BASE_PINOUT,
  baseTarget,
  findPlatter,
  isPlatterConfigured,
  isTurntableProfile,
  makeTurntableProfile,
  platterPins,
} from './turntableSetup';

const P = 'guides.dj-turntable.steps';

const BASE_COLORS: Record<string, string> = {
  crossfader: 'grape',
  effectsDial: 'violet',
  euphoria: 'yellow',
};

// Built once, as the pin pickers watch their target for changes
const BASE_ROWS = BASE_PINOUT.map(({ key, pin, analog, output }) => ({
  key,
  target: baseTarget({ key, output }),
  color: BASE_COLORS[key] ?? 'teal',
  pin,
  analog,
}));

function platterInput(left: boolean, type: proto.DJHeroPlatterInputType) {
  return (m: proto.IMapping) => {
    const status = useConfigStore.getState().deviceStatus[m.input?.djhPlatter?.deviceid ?? ''];
    return (
      m.input?.djhPlatter?.type === type && (status?.device.djhTurntable?.left ?? true) === left
    );
  };
}

function PlatterStatus({ left }: { left: boolean }) {
  const { t } = useTranslation();
  const connected = useConfigStore((state) => state.connected);
  const platter = useConfigStore((state) => findPlatter(state, left));
  const side = t(`${P}.tt-platters.${left ? 'left' : 'right'}`);
  const C = 'guides.dj-turntable.check';
  const status = !connected
    ? t('guides.common.picoNotConnected')
    : !platter
      ? t(`${C}.platterNotAdded`)
      : platter.connected
        ? t(`${C}.platterConnected`)
        : t(`${C}.platterNotDetected`);
  return (
    <Badge
      size="lg"
      tt="none"
      color={!connected || !platter ? 'gray' : platter.connected ? 'teal' : 'orange'}
      variant="light"
      leftSection={<IconDisc size={16} />}
    >
      {side}: {status}
    </Badge>
  );
}

// Supplies
export function TurntableIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.tt-intro`;
  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <GuideList iconColor="grape" items={t(`${S}.supplies`, { returnObjects: true })} />
      <Text size="sm">{t(`${S}.keepBoard`)}</Text>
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

function PlatterDriver({ left }: { left: boolean }) {
  const { t } = useTranslation();
  const S = `${P}.tt-platters.${left ? 'leftDriver' : 'rightDriver'}`;
  return (
    <LiveDriver
      label={t(`${S}.enable`)}
      activeLabel={t(`${S}.active`)}
      active={useConfigStore((state) => isPlatterConfigured(state, left))}
      onEnable={() => addPlatter(left)}
    />
  );
}

// A platter that's on: whether it's found, its buttons and how it's turning
function PlatterLive({ left }: { left: boolean }) {
  const { t } = useTranslation();
  const S = `${P}.tt-platters`;
  const configured = useConfigStore((state) => isPlatterConfigured(state, left));
  const T = proto.DJHeroPlatterInputType;
  if (!configured) {
    return null;
  }
  const buttons: LiveInput[] = [
    { label: t(`${S}.btnGreen`), color: 'green', match: platterInput(left, T.DJHeroPlatterGreen) },
    { label: t(`${S}.btnRed`), color: 'red', match: platterInput(left, T.DJHeroPlatterRed) },
    { label: t(`${S}.btnBlue`), color: 'blue', match: platterInput(left, T.DJHeroPlatterBlue) },
  ];
  return (
    <Paper withBorder radius="md" p="sm">
      <Stack gap="sm">
        <PlatterStatus left={left} />
        <LiveButtons inputs={buttons} />
        <LiveAxis
          input={{
            label: t(`${S}.turning`),
            color: 'grape',
            match: platterInput(left, T.DJHeroPlatterVelocity),
          }}
          notMappedLabel={t(`${S}.notMapped`)}
        />
      </Stack>
    </Paper>
  );
}

// Wiring the platters and turning them on
export function TurntablePlattersStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.tt-platters`;
  const i2c = useConfigStore(
    (state) => (findPlatter(state, true) ?? findPlatter(state, false))?.device.djhTurntable?.i2c
  );
  const pins = platterPins(i2c);
  const live = useGuideLive();
  const anyOn = useConfigStore(
    (state) => isPlatterConfigured(state, true) || isPlatterConfigured(state, false)
  );

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepRemove`)}
          <Box my={6} maw={360}>
            <GuidePhoto
              src="/guides/dj-turntable-mainboard.jpg"
              alt={t(`${S}.photoCaption`)}
              caption={t(`${S}.photoCaption`)}
            />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepWires`)}
          <Box my={6}>
            <WireTable
              heading={t(`${S}.thWire`)}
              rows={[
                { key: 'power', wire: '+V', pin: labelWithPin('3V3(OUT)', 36) },
                { key: 'data', wire: 'DATA', pin: gpPin(pins.sda) },
                { key: 'clk', wire: 'CLK', pin: gpPin(pins.scl) },
                { key: 'ground', wire: '0V', pin: labelWithPin('GND', 38) },
              ]}
            />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepDriver`)}
          <PlatterDriver left />
          <PlatterDriver left={false} />
          {live && anyOn && <DriverSettings kind="djhTurntable" />}
        </List.Item>
        <List.Item>
          {t(`${S}.stepCheck`)}
          <LiveOnly>
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" verticalSpacing="xs">
              <PlatterLive left />
              <PlatterLive left={false} />
            </SimpleGrid>
          </LiveOnly>
        </List.Item>
      </LiveSteps>

      <MoreDetail>
        <Text size="sm">{t(`${S}.detailSides`)}</Text>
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

// Wiring the base's own controls to the Pico's pins
export function TurntableBaseStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.tt-base`;
  const live = useGuideLive();
  const turntable = useConfigStore(isTurntableProfile);
  const pinsFor = (analog: boolean): LivePin[] =>
    BASE_ROWS.filter((row) => row.analog === analog).map(({ key, ...row }) => ({
      label: t(`${S}.controls.${key}`),
      ...row,
    }));

  const guideContent = (
    <Stack gap="md">
      {/* The controls below go in the current profile, which might be for something else */}
      {live && !turntable && (
        <Alert color="orange" icon={<IconAlertTriangle size={16} />}>
          {t(`${S}.otherProfile`)}
          <LiveDriver
            label={t(`${S}.makeTurntable`)}
            activeLabel=""
            active={false}
            onEnable={makeTurntableProfile}
          />
        </Alert>
      )}
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepDials`)}
          <LivePins hint={t('guides.live.moveHint')} pins={pinsFor(true)} />
        </List.Item>
        <List.Item>
          {t(`${S}.stepButtons`)}
          <LivePins pins={pinsFor(false)} />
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

// Whether the Pico sees each platter, and how to check scratching, shown alongside the test step
export function TurntableCheck() {
  const { t } = useTranslation();
  const C = 'guides.dj-turntable.check';
  return (
    <Stack gap="xs">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <PlatterStatus left />
      <PlatterStatus left={false} />
      <Text size="xs">{t(`${C}.scratchTestText`)}</Text>
    </Stack>
  );
}
