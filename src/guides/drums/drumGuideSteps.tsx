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
import { DrumWiringSchematic, PiezoSchematic } from './DrumSchematics';
import {
  ADS_CHANNELS,
  adsPins,
  configureDrumKit,
  countMappedPads,
  directPins,
  DRUM_CHIPS,
  DRUM_LAYOUTS,
  DrumChip,
  drumChip,
  DrumLayout,
  drumLayout,
  DrumPad,
  findAds,
  findKit,
  findMux,
  isDrumKitConfigured,
  layoutFamily,
  MUX_CHIPS,
  muxPins,
  sameOutput,
} from './drumSetup';

const P = 'guides.drum-kit.steps';

// The chips' own pins for channels 0 to 6, as on their pinouts
const CHIP_PINS_4051 = [13, 14, 15, 12, 1, 5, 2];
const CHIP_PINS_4067 = [9, 8, 7, 6, 5, 4, 3];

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

function PadMonitor({ pad }: { pad: DrumPad }) {
  const { t } = useTranslation();
  const W = `${P}.drum-wiring`;
  const color = pad.colour ?? 'grape';
  const idx = useConfigStore((state) => {
    const mappings = state.config.profiles?.[state.currentProfile]?.mappings ?? [];
    return mappings.findIndex((m) => sameOutput(m.mapping, pad.output));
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
  const chip = wired?.multiplexer ?? wired?.ads1115;
  const gpio = wired?.gpio;
  const source = !mapping
    ? t(`${W}.padNotMapped`)
    : chip
      ? t(`${W}.padMuxChannel`, { channel: chip.channel })
      : gpio && gpio.pin >= 0
        ? `GP${gpio.pin}`
        : t(`${W}.padOtherInput`);

  return (
    <Paper withBorder p="xs" radius="md">
      <Stack gap="xs">
        <Group justify="space-between">
          <Badge color={color} variant={mapping ? 'filled' : 'outline'}>
            {t(`${W}.pad.${pad.key}`)}
          </Badge>
          <Text size="xs" c="dimmed">
            {source}
          </Text>
        </Group>
        <Progress value={(value / 65535) * 100} color={color} size="sm" radius="xl" />
      </Stack>
    </Paper>
  );
}

function DrumHitMonitor() {
  const layout = useConfigStore(drumLayout);
  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" verticalSpacing="xs">
      {DRUM_LAYOUTS[layout].map((pad) => (
        <PadMonitor key={pad.key} pad={pad} />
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

// Wiring the piezos and the chip they go through, and turning it on
export function DrumPadWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.drum-wiring`;
  const mux = useConfigStore((state) => findMux(state)?.device.multiplexer);
  const ads = adsPins(useConfigStore((state) => findAds(state)?.device.ads1115));
  const kit = useConfigStore((state) => findKit(state)?.device.drumKit);
  const currentChip = useConfigStore(drumChip);
  const currentLayout = useConfigStore(drumLayout);
  const configured = useConfigStore(isDrumKitConfigured);
  const [layout, setLayout] = React.useState<DrumLayout>(currentLayout);
  const family = layoutFamily(layout);
  const [chip, setChip] = React.useState<DrumChip>(() => currentChip ?? 'ads1115');
  // Picking another kit or chip needs setting up again
  const active = configured && currentLayout === layout && currentChip === chip;
  const enable = () => configureDrumKit(layout, chip);

  const pins = muxPins(mux);
  const onAds = chip === 'ads1115';
  const sixteen = !!MUX_CHIPS.find((c) => c.value === chip)?.sixteen;
  const direct = directPins(kit, layout);
  const pads = DRUM_LAYOUTS[layout];
  const padPin = (pad: DrumPad, channel: number) => {
    if (onAds) {
      return channel < ADS_CHANNELS ? `ADS1115 A${channel}` : gpPin(direct[pad.key]!);
    }
    return sixteen
      ? labelWithPin(`I${channel}`, CHIP_PINS_4067[channel])
      : labelWithPin(`Y${channel}`, CHIP_PINS_4051[channel]);
  };

  const v3 = labelWithPin('3V3(OUT)', 36);
  const ground = labelWithPin('GND', 38);
  // The schematic shows the chip's ground pins as one wire
  const chipWires: {
    key: string;
    wire: string;
    pin: string;
    kind: 'power' | 'ground' | 'signal';
  }[] = onAds
    ? [
        { key: 'vdd', wire: 'VDD', pin: v3, kind: 'power' },
        { key: 'gnd', wire: 'GND', pin: ground, kind: 'ground' },
        { key: 'scl', wire: 'SCL', pin: gpPin(ads.scl), kind: 'signal' },
        { key: 'sda', wire: 'SDA', pin: gpPin(ads.sda), kind: 'signal' },
        { key: 'addr', wire: 'ADDR', pin: ground, kind: 'ground' },
        { key: 'alrt', wire: 'ALRT', pin: gpPin(ads.interrupt), kind: 'signal' },
      ]
    : [
        { key: 'com', wire: sixteen ? 'COMMON' : 'Z', pin: gpPin(pins.com), kind: 'signal' },
        { key: 's0', wire: 'S0', pin: gpPin(pins.s0), kind: 'signal' },
        { key: 's1', wire: 'S1', pin: gpPin(pins.s1), kind: 'signal' },
        { key: 's2', wire: 'S2', pin: gpPin(pins.s2), kind: 'signal' },
        ...(sixteen
          ? [{ key: 's3', wire: 'S3', pin: gpPin(pins.s3), kind: 'signal' as const }]
          : []),
        { key: 'vcc', wire: 'VCC', pin: v3, kind: 'power' },
        { key: 'gnd', wire: sixteen ? 'GND, E' : 'GND, VEE, E', pin: ground, kind: 'ground' },
      ];
  const chipRows = chipWires.map(({ key, wire, pin }) => ({
    key,
    wire:
      key === 'gnd' && !onAds ? t(`${S}.${sixteen ? 'groundPins4067' : 'groundPins4051'}`) : wire,
    pin,
  }));
  const schematic = (
    <div>
      <DrumWiringSchematic
        chip={{
          name: DRUM_CHIPS.find((c) => c.value === chip)!.label,
          wires: chipWires.map(({ wire, pin, kind }) => ({ name: wire, pin, kind })),
        }}
        pads={pads.flatMap((pad) => {
          if (pad.channel == null) {
            return [];
          }
          const onPico = onAds && pad.channel >= ADS_CHANNELS;
          return {
            key: pad.key,
            label: t(`${S}.pad.${pad.key}`),
            colour: pad.colour,
            chipPin: onPico ? undefined : `${onAds ? 'A' : sixteen ? 'I' : 'Y'}${pad.channel}`,
            picoPin: onPico ? gpPin(direct[pad.key]!) : undefined,
          };
        })}
        kickSwitch={
          family === 'rb'
            ? { label: t(`${S}.pad.kick`), pin: gpPin(direct.kick!), ground }
            : undefined
        }
      />
      <Text size="xs" c="dimmed" mt={4}>
        {t(`${S}.schematicCaption`)}
      </Text>
    </div>
  );

  const guideContent = (
    <Stack gap="md">
      <GuideChoice
        label={t(`${S}.familyLabel`)}
        hint={t(`${S}.familyHint.${family}`)}
        value={family}
        onChange={(next) => setLayout(next)}
        options={[
          { value: 'gh', label: t(`${S}.familyGh`) },
          { value: 'rb', label: t(`${S}.familyRb`) },
        ]}
      />
      {family === 'rb' && (
        <GuideChoice<DrumLayout>
          label={t(`${S}.cymbalsLabel`)}
          hint={t(`${S}.cymbalsHint`)}
          value={layout}
          onChange={setLayout}
          options={[
            { value: 'rb', label: t(`${S}.cymbalsNo`) },
            { value: 'rbCymbals', label: t(`${S}.cymbalsYes`) },
          ]}
        />
      )}
      <GuideChoice
        label={t(`${S}.chipLabel`)}
        hint={t(`${S}.${onAds ? 'chipHintAds' : 'chipHint'}`)}
        value={chip}
        onChange={setChip}
        options={DRUM_CHIPS.map((c) => ({ value: c.value, label: c.label }))}
      />

      {schematic}

      <LiveSteps>
        <List.Item>
          {t(`${S}.stepPiezo`)}
          <Box my={6}>
            <PiezoSchematic piezo={t(`${S}.piezo`)} signal={t(`${S}.redWire`)} />
          </Box>
        </List.Item>
        {onAds ? (
          <List.Item>
            {t(`${S}.stepAds`)}
            <Box my={6}>
              <WireTable heading={t(`${S}.thAdsPin`)} rows={chipRows} />
            </Box>
          </List.Item>
        ) : (
          <List.Item>
            {t(`${S}.stepMux`)}
            <Stack gap="sm" my={6}>
              <WireTable heading={t(`${S}.thMuxPin`)} rows={chipRows} />
              <Box maw={sixteen ? 360 : 180}>
                <GuidePhoto
                  src={sixteen ? '/guides/drums/cd4067.png' : '/guides/drums/cd4051.png'}
                  alt={t(`${IMAGE_ALT}.${sixteen ? 'mux4067' : 'mux4051'}`)}
                />
              </Box>
            </Stack>
          </List.Item>
        )}
        <List.Item>
          {t(`${S}.${onAds ? 'stepPadsAds' : 'stepPads'}`)}
          <Box my={6}>
            <WireTable
              heading={t(`${S}.thPad`)}
              pinHeading={t(`${S}.${onAds ? 'thRedWire' : 'thMuxPin'}`)}
              rows={pads.flatMap((pad) =>
                pad.channel == null
                  ? []
                  : {
                      key: pad.key,
                      wire: (
                        <SignalLabel colour={pad.colour}>{t(`${S}.pad.${pad.key}`)}</SignalLabel>
                      ),
                      pin: padPin(pad, pad.channel),
                    }
              )}
            />
          </Box>
        </List.Item>
        {family === 'rb' && (
          <List.Item>{t(`${S}.stepKick`, { pin: gpPin(direct.kick!) })}</List.Item>
        )}
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            kind={onAds ? 'ads1115' : 'multiplexer'}
            // An analog multiplexer can't tell the Pico it's there
            showFound={onAds}
            label={t(`${S}.${currentChip ? 'updateBtn' : 'createBtn'}`)}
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

// Whether the piezos' chip is set up, and each pad's raw reading against its threshold, shown
// alongside the test step
export function DrumCheck() {
  const { t } = useTranslation();
  const C = `guides.drum-kit.check`;
  const connected = useConfigStore((state) => state.connected);
  const chip = useConfigStore(drumChip);
  const mapped = useConfigStore((state) => countMappedPads(state, drumLayout(state)));
  const status = !connected
    ? t('guides.common.picoNotConnected')
    : !chip
      ? t(`${C}.muxMissing`)
      : t(`${C}.muxConfigured`, { count: mapped });

  return (
    <Stack gap="xs">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <Badge
        size="lg"
        color={connected && chip ? 'teal' : 'gray'}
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
