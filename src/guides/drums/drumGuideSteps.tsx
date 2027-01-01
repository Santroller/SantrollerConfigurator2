import React from 'react';
import { IconInfoCircle, IconMusic } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Badge,
  Box,
  Group,
  List,
  Paper,
  Progress,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideChoice } from '../components/GuideChoice';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { SignalLabel } from '../components/SignalLabel';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { GuideStepProps } from '../types';
import { wiredInput } from '../wiredInputs';
import { gpPin, IMAGE_ALT, labelWithPin } from '../wiringText';
import {
  configureDrumMux,
  countMappedPads,
  DRUM_PADS,
  DrumFamily,
  drumFamily,
  DrumPad,
  findMux,
  isDrumMuxConfigured,
  MUX_CHIPS,
  MuxChip,
  muxChip,
  muxPins,
  padOutput,
  sameOutput,
} from './drumSetup';

const P = 'guides.drum-kit.steps';

// The chips' own pins for channels 0 to 5, as on their pinouts
const CHIP_PINS_4051 = [13, 14, 15, 12, 1, 5];
const CHIP_PINS_4067 = [9, 8, 7, 6, 5, 4];

// Hits only last a few milliseconds, so hold the highest reading long enough to see it
function usePeakHold(value: number, holdMs = 500) {
  const [peak, setPeak] = React.useState(0);
  React.useEffect(() => {
    setPeak((current) => Math.max(current, value));
  }, [value]);
  React.useEffect(() => {
    if (peak === 0) {
      return;
    }
    const timer = setTimeout(() => setPeak(0), holdMs);
    return () => clearTimeout(timer);
  }, [peak, holdMs]);
  return Math.max(peak, value);
}

function PadMonitor({ pad, family }: { pad: DrumPad; family: DrumFamily }) {
  const { t } = useTranslation();
  const W = `${P}.drum-wiring`;
  const output = padOutput(pad, family);
  const idx = useConfigStore((state) => {
    const mappings = state.config.profiles?.[state.currentProfile]?.mappings ?? [];
    return output ? mappings.findIndex((m) => sameOutput(m.mapping, output)) : -1;
  });
  const mapping = useConfigStore((state) =>
    idx === -1 ? undefined : state.config.profiles?.[state.currentProfile]?.mappings?.[idx]
  );
  const raw = useConfigStore((state) =>
    idx === -1 ? 0 : (state.mappingStatus[state.currentProfile]?.[idx]?.stateRaw ?? 0)
  );
  const value = usePeakHold(raw);
  // What the pad is wired to, through the drum kit the guide puts it on
  const wired = useConfigStore((state) => wiredInput(state, mapping?.input));
  const mux = wired?.multiplexer;
  const gpio = wired?.gpio;
  const source = !mapping
    ? t(`${W}.padNotMapped`)
    : mux
      ? t(`${W}.padMuxChannel`, { channel: mux.channel })
      : gpio && gpio.pin >= 0
        ? `GP${gpio.pin}`
        : t(`${W}.padOtherInput`);

  return (
    <Paper withBorder p="xs" radius="md">
      <Stack gap="xs">
        <Group justify="space-between">
          <Badge color={pad.color} variant={mapping ? 'filled' : 'outline'}>
            {t(`${W}.pad.${pad.key}`)}
          </Badge>
          <Text size="xs" c="dimmed">
            {source}
          </Text>
        </Group>
        <Progress value={(value / 65535) * 100} color={pad.color} size="sm" radius="xl" />
      </Stack>
    </Paper>
  );
}

function DrumHitMonitor() {
  const family = useConfigStore(drumFamily);
  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" verticalSpacing="xs">
      {DRUM_PADS.filter((pad) => padOutput(pad, family)).map((pad) => (
        <PadMonitor key={pad.key} pad={pad} family={family} />
      ))}
    </SimpleGrid>
  );
}

// Supplies
export function DrumIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.drum-intro`;
  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <GuideList iconColor="orange" items={t(`${S}.supplies`, { returnObjects: true })} />
      <Alert color="blue" icon={<IconInfoCircle size={16} />}>
        {t(`${S}.otherKits`)}
      </Alert>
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

// Wiring the piezos and the multiplexer, and turning it on
export function DrumPadWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.drum-wiring`;
  const mux = useConfigStore((state) => findMux(state)?.device.multiplexer);
  const profileFamily = useConfigStore(drumFamily);
  const configured = useConfigStore(isDrumMuxConfigured);
  const [family, setFamily] = React.useState<DrumFamily>(profileFamily);
  const [chip, setChip] = React.useState<MuxChip>(() => muxChip(mux) ?? '74hc4051');
  // Picking another kit or chip needs setting up again
  const active = configured && profileFamily === family && muxChip(mux) === chip;
  const enable = () => configureDrumMux(family, chip);

  const pins = muxPins(mux);
  const { sixteen } = MUX_CHIPS.find((c) => c.value === chip)!;

  const guideContent = (
    <Stack gap="md">
      <GuideChoice
        label={t(`${S}.familyLabel`)}
        hint={t(`${S}.familyHint.${family}`)}
        value={family}
        onChange={setFamily}
        options={[
          { value: 'gh', label: t(`${S}.familyGh`) },
          { value: 'rb', label: t(`${S}.familyRb`) },
        ]}
      />
      <GuideChoice
        label={t(`${S}.chipLabel`)}
        hint={t(`${S}.chipHint`)}
        value={chip}
        onChange={setChip}
        options={MUX_CHIPS.map((c) => ({ value: c.value, label: c.label }))}
      />

      <LiveSteps>
        <List.Item>{t(`${S}.stepPiezo`)}</List.Item>
        <List.Item>
          {t(`${S}.stepMux`)}
          <Stack gap="sm" my={6}>
            <WireTable
              heading={t(`${S}.thMuxPin`)}
              rows={[
                { key: 'com', wire: sixteen ? 'COMMON' : 'Z', pin: gpPin(pins.com) },
                { key: 's0', wire: 'S0', pin: gpPin(pins.s0) },
                { key: 's1', wire: 'S1', pin: gpPin(pins.s1) },
                { key: 's2', wire: 'S2', pin: gpPin(pins.s2) },
                ...(sixteen ? [{ key: 's3', wire: 'S3', pin: gpPin(pins.s3) }] : []),
                { key: 'vcc', wire: 'VCC', pin: labelWithPin('3V3(OUT)', 36) },
                {
                  key: 'gnd',
                  wire: t(`${S}.${sixteen ? 'groundPins4067' : 'groundPins4051'}`),
                  pin: labelWithPin('GND', 38),
                },
              ]}
            />
            <Box maw={sixteen ? 360 : 180}>
              <GuidePhoto
                src={sixteen ? '/guides/drums/cd4067.png' : '/guides/drums/cd4051.png'}
                alt={t(`${IMAGE_ALT}.${sixteen ? 'mux4067' : 'mux4051'}`)}
              />
            </Box>
          </Stack>
        </List.Item>
        <List.Item>
          {t(`${S}.stepPads`)}
          <Box my={6}>
            <WireTable
              heading={t(`${S}.thPad`)}
              pinHeading={t(`${S}.thMuxPin`)}
              rows={DRUM_PADS.filter((pad) => padOutput(pad, family)).map((pad) => ({
                key: pad.key,
                // The kick pedal has no colour of its own
                wire: (
                  <SignalLabel colour={pad.key === 'kick' ? undefined : pad.key}>
                    {t(`${S}.pad.${pad.key}`)}
                  </SignalLabel>
                ),
                pin: sixteen
                  ? labelWithPin(`I${pad.channel}`, CHIP_PINS_4067[pad.channel])
                  : labelWithPin(`Y${pad.channel}`, CHIP_PINS_4051[pad.channel]),
              }))}
            />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            kind="multiplexer"
            showFound={false}
            label={t(`${S}.${mux ? 'updateBtn' : 'createBtn'}`)}
            activeLabel={t(`${S}.active`)}
            active={active}
            onEnable={enable}
          />
        </List.Item>
        <List.Item>
          {t(`${S}.stepCheck`)}
          {active && (
            <LiveOnly>
              <DrumHitMonitor />
            </LiveOnly>
          )}
        </List.Item>
      </LiveSteps>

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
      live
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}

// Whether the multiplexer is set up, and each pad's raw reading against its threshold, shown
// alongside the test step
export function DrumCheck() {
  const { t } = useTranslation();
  const C = `guides.drum-kit.check`;
  const connected = useConfigStore((state) => state.connected);
  const mux = useConfigStore((state) => findMux(state)?.device.multiplexer);
  const mapped = useConfigStore((state) => countMappedPads(state, drumFamily(state)));
  const status = !connected
    ? t('guides.common.picoNotConnected')
    : !mux
      ? t(`${C}.muxMissing`)
      : t(`${C}.muxConfigured`, { count: mapped });

  return (
    <Stack gap="xs">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <Badge
        size="lg"
        color={connected && mux ? 'teal' : 'gray'}
        variant="light"
        leftSection={<IconMusic size={16} />}
        tt="none"
      >
        {status}
      </Badge>
      <Text size="xs" c="dimmed">
        {t(`${C}.verifyPrompt`)}
      </Text>
      <DrumHitMonitor />
      <Text size="sm" fw={600} mt="xs">
        {t(`${C}.tipsTitle`)}
      </Text>
      <Text size="xs">{t(`${C}.tipsText`)}</Text>
    </Stack>
  );
}
