import React from 'react';
import { IconAlertTriangle } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Badge, Box, Group, Image, List, Stack, Text } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideChoice } from '@/guides/components/GuideChoice';
import { LiveDriver, LivePins, useGuideLive } from '@/guides/components/LiveInputs';
import { LiveSteps } from '@/guides/components/LiveSteps';
import { MoreDetail } from '@/guides/components/MoreDetail';
import { SignalLabel } from '@/guides/components/SignalLabel';
import { StepWorkbench } from '@/guides/components/StepWorkbench';
import { WireTable } from '@/guides/components/WireTable';
import { GuideStepProps } from '@/guides/types';
import { IMAGE_ALT, WireColour } from '../../wiringText';
import {
  configureDirectGpioFrets,
  configureGh5Neck,
  configureMpr121Slider,
  configureRbMatrixFrets,
  configureRbShiftedFrets,
  GUITAR_TARGETS,
  isGh5NeckConfigured,
  isMpr121Configured,
  isRbMatrixConfigured,
  isRbShiftedConfigured,
  isTargetPressed,
  PinMappingTarget,
  removeRbMatrixFrets,
  removeRbShiftedFrets,
  useGuitarFamily,
  useGuitarI2cPins,
} from '../guitarMappingUtils';

const F = 'guides.direct-pico-guitar.steps.frets';

type PinRow = { wire: string; colour?: WireColour; pin: string };

export type FretWiringMode = 'direct' | 'gh5' | 'mpr121' | 'rb_solo' | 'rb_shifted';

const COLOURS = ['green', 'red', 'yellow', 'blue', 'orange'] as const;
const T = GUITAR_TARGETS;
const MAIN = [T.FRET_GREEN, T.FRET_RED, T.FRET_YELLOW, T.FRET_BLUE, T.FRET_ORANGE];
const SOLO = [T.SOLO_GREEN, T.SOLO_RED, T.SOLO_YELLOW, T.SOLO_BLUE, T.SOLO_ORANGE];
const SLIDER = [T.TAP_GREEN, T.TAP_RED, T.TAP_YELLOW, T.TAP_BLUE, T.TAP_ORANGE];

function LiveFret({ target, colour }: { target: PinMappingTarget; colour: string }) {
  const { t } = useTranslation();
  const pressed = useConfigStore((state) => isTargetPressed(state, target));
  return (
    <Badge size="lg" color={colour} variant={pressed ? 'filled' : 'outline'}>
      {t(`${F}.short.${colour}`)}
    </Badge>
  );
}

// Lights up as the neck is pressed, for necks that are read whole rather than a pin at a time
function LiveFrets({ rows }: { rows: { label: string; targets: PinMappingTarget[] }[] }) {
  if (!useGuideLive()) {
    return null;
  }
  return (
    <Stack gap="xs" my={6}>
      {rows.map(({ label, targets }) => (
        <div key={label}>
          <Text size="xs" c="dimmed" mb={4}>
            {label}
          </Text>
          <Group gap={6}>
            {targets.map((target, i) => (
              <LiveFret key={target.name} target={target} colour={COLOURS[i]} />
            ))}
          </Group>
        </div>
      ))}
    </Stack>
  );
}

export function FretsStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const i2cPins = useGuitarI2cPins();
  const connected = useConfigStore((state) => state.connected);
  const isGh5Active = useConfigStore((state) => isGh5NeckConfigured(state));
  const isMatrixActive = useConfigStore(isRbMatrixConfigured);
  const isShiftedActive = useConfigStore(isRbShiftedConfigured);
  const isMpr121Active = useConfigStore(isMpr121Configured);
  const family = useGuitarFamily();

  const [wiringMode, setWiringMode] = React.useState<FretWiringMode>(() => {
    const saved = localStorage.getItem('santroller_guitar_fret_mode');
    if (family === 'rb') {
      if (saved === 'rb_solo' || saved === 'rb_shifted' || saved === 'direct') {
        return saved;
      }
      // The split neck method was folded into Direct GPIO
      if (saved === 'rb_split') {
        return 'direct';
      }
      if (isShiftedActive) {
        return 'rb_shifted';
      }
      if (isMatrixActive) {
        return 'rb_solo';
      }
      return 'rb_solo';
    }
    if (saved === 'direct' || saved === 'gh5' || saved === 'mpr121') {
      return saved;
    }
    return isGh5Active ? 'gh5' : 'direct';
  });

  const handleModeChange = (mode: string) => {
    const val = mode as FretWiringMode;
    setWiringMode(val);
    localStorage.setItem('santroller_guitar_fret_mode', val);
    // Without a controller this only picks which instructions to show
    if (!connected) {
      return;
    }

    // Free the pins and fret mappings of the RB methods that this one replaces (the matrix rows on
    // GP14 / GP15 clash with direct wiring's solo frets), then put the frets back on the GP2-GP6
    // lines the neck was already wired to
    const removedMatrix = val !== 'rb_solo' && removeRbMatrixFrets();
    const removedShifted = val !== 'rb_shifted' && removeRbShiftedFrets();
    if ((removedMatrix || removedShifted) && val === 'direct') {
      configureDirectGpioFrets();
    }
  };

  // Options adapt to Guitar Hero vs Rock Band
  const selectorOptions: { label: string; value: FretWiringMode }[] =
    family === 'rb'
      ? [
          { label: t(`${F}.methodRbSolo`), value: 'rb_solo' },
          {
            label: t(`${F}.methodRbShifted`),
            value: 'rb_shifted',
          },
          { label: t(`${F}.methodDirectRb`), value: 'direct' },
        ]
      : [
          { label: t(`${F}.methodDirect`), value: 'direct' },
          { label: t(`${F}.methodGh5`), value: 'gh5' },
          { label: t(`${F}.methodMpr121`), value: 'mpr121' },
        ];

  // The Pico pins a neck's wires go to, by what each wire is
  const pinTable = (heading: string, rows: PinRow[]) => (
    <WireTable
      heading={heading}
      rows={rows.map(({ wire, colour, pin }) => ({
        key: wire,
        wire: <SignalLabel colour={colour}>{wire}</SignalLabel>,
        pin,
      }))}
    />
  );
  const picoPin = (gp: number, pin: number) => t(`${F}.picoPin`, { gp, pin });
  // The five fret lines are the same for every 7-wire neck
  const fretLines: PinRow[] = [
    { wire: t(`${F}.wireGreen`), colour: 'green', pin: picoPin(2, 4) },
    { wire: t(`${F}.wireRed`), colour: 'red', pin: picoPin(3, 5) },
    { wire: t(`${F}.wireYellow`), colour: 'yellow', pin: picoPin(4, 6) },
    { wire: t(`${F}.wireBlue`), colour: 'blue', pin: picoPin(5, 7) },
    { wire: t(`${F}.wireOrange`), colour: 'orange', pin: picoPin(6, 9) },
  ];
  const fretPins = MAIN.map((target, i) => ({
    label: t(`${F}.main.${COLOURS[i]}`),
    target,
    color: COLOURS[i],
    pin: 2 + i,
  }));
  const soloPins = SOLO.map((target, i) => ({
    label: t(`${F}.solo.${COLOURS[i]}`),
    target,
    color: COLOURS[i],
    pin: 12 + i,
  }));
  const mainRow = { label: t(`${F}.liveMain`), targets: MAIN };
  const soloRow = { label: t(`${F}.liveSolo`), targets: SOLO };
  const sliderRow = { label: t(`${F}.liveSlider`), targets: SLIDER };

  // What to do for each kind of neck, with anything that only explains it under More detail
  const guideContent = (
    <Stack gap="md">
      <GuideChoice
        label={t(`${F}.wiringMethodLabel`)}
        options={selectorOptions}
        value={wiringMode}
        onChange={handleModeChange}
        hint={t(
          `${F}.methodHint.${wiringMode === 'direct' && family === 'rb' ? 'directRb' : wiringMode}`
        )}
      />

      {/* Guitar Hero frets, each on its own pin */}
      {wiringMode === 'direct' && family !== 'rb' && (
        <>
          <div>
            <Image
              src="/guides/guitar/xplorer.jpg"
              radius="md"
              alt={t(`${IMAGE_ALT}.fretPcbTraces`)}
            />
            <Text size="xs" c="dimmed" ta="center" mt={4}>
              {t(`${F}.pcbCaption`)}
            </Text>
          </div>
          <LiveSteps>
            <List.Item>{t(`${F}.stepGround`)}</List.Item>
            <List.Item>{t(`${F}.stepSolderGround`)}</List.Item>
            <List.Item>
              {t(`${F}.stepSolderSignals`)}
              <LivePins pins={fretPins} />
            </List.Item>
          </LiveSteps>
          <MoreDetail>
            <Text size="sm">{t(`${F}.detailGround`)}</Text>
            <Text size="sm">{t(`${F}.detailPullUps`)}</Text>
          </MoreDetail>
        </>
      )}

      {/* Rock Band frets, main and solo each on their own pin */}
      {wiringMode === 'direct' && family === 'rb' && (
        <>
          <LiveSteps>
            <List.Item>{t(`${F}.stepSoloWires`)}</List.Item>
            <List.Item>{t(`${F}.stepBothGrounds`)}</List.Item>
            <List.Item>
              {t(`${F}.stepMainSignals`)}
              <LivePins pins={fretPins} />
            </List.Item>
            <List.Item>
              {t(`${F}.stepSoloSignals`)}
              <LivePins pins={soloPins} hint={false} />
            </List.Item>
          </LiveSteps>
          <MoreDetail>
            <Text size="sm">{t(`${F}.detailGround`)}</Text>
            <Text size="sm">{t(`${F}.detailPullUps`)}</Text>
          </MoreDetail>
        </>
      )}

      {/* GH5 neck, over I2C */}
      {wiringMode === 'gh5' && (
        <>
          <Alert
            color="red"
            icon={<IconAlertTriangle size={16} />}
            title={t(`${F}.gh5VoltageTitle`)}
          >
            {t(`${F}.gh5VoltageWarning`)}
          </Alert>
          <LiveSteps>
            <List.Item>
              {t(`${F}.gh5StepWires`)}
              <Box my={6} maw={560}>
                {pinTable(t(`${F}.thNeckPin`), [
                  { wire: t(`${F}.neckVcc`), pin: t(`${F}.pin3v3`) },
                  { wire: t(`${F}.neckGnd`), pin: t(`${F}.pinGnd`) },
                  { wire: t(`${F}.neckSda`), pin: i2cPins.sdaPin },
                  { wire: t(`${F}.neckScl`), pin: i2cPins.sclPin },
                ])}
              </Box>
            </List.Item>
            <List.Item>
              {t(`${F}.stepDriver`)}
              <LiveDriver
                label={t(`${F}.gh5DriverBtn`)}
                activeLabel={t(`${F}.gh5DriverActive`, i2cPins)}
                active={isGh5Active}
                onEnable={configureGh5Neck}
                kind="gh5Neck"
              />
            </List.Item>
            <List.Item>
              {t(`${F}.stepTestSlider`)}
              <LiveFrets rows={[mainRow, sliderRow]} />
            </List.Item>
          </LiveSteps>
        </>
      )}

      {/* Rock Band 7-wire matrix */}
      {wiringMode === 'rb_solo' && (
        <>
          <Alert
            color="red"
            icon={<IconAlertTriangle size={16} />}
            title={t(`${F}.rbSoloNoGndTitle`)}
          >
            {t(`${F}.rbSoloNoGnd`)}
          </Alert>
          <LiveSteps>
            <List.Item>
              {t(`${F}.rbStepWires`)}
              <Box my={6} maw={560}>
                {pinTable(t(`${F}.thNeckWire`), [
                  ...fretLines,
                  { wire: t(`${F}.wireMainCommon`), pin: picoPin(14, 19) },
                  { wire: t(`${F}.wireSoloCommon`), pin: picoPin(15, 20) },
                ])}
              </Box>
            </List.Item>
            <List.Item>
              {t(`${F}.stepDriver`)}
              <LiveDriver
                label={t(`${F}.rbSoloDriverBtn`)}
                activeLabel={t(`${F}.rbSoloDriverActive`)}
                active={isMatrixActive}
                onEnable={configureRbMatrixFrets}
              />
            </List.Item>
            <List.Item>
              {t(`${F}.stepTestSolo`)}
              <LiveFrets rows={[mainRow, soloRow]} />
            </List.Item>
          </LiveSteps>
          <MoreDetail>
            <Text size="sm">{t(`${F}.detailMatrix`)}</Text>
          </MoreDetail>
        </>
      )}

      {/* Rock Band 7-wire with a solo line */}
      {wiringMode === 'rb_shifted' && (
        <>
          <LiveSteps>
            <List.Item>
              {t(`${F}.rbStepWires`)}
              <Box my={6} maw={560}>
                {pinTable(t(`${F}.thNeckWire`), [
                  ...fretLines,
                  { wire: t(`${F}.wireSoloBus`), pin: picoPin(12, 16) },
                  { wire: t(`${F}.wireGround`), pin: t(`${F}.pinGnd`) },
                ])}
              </Box>
            </List.Item>
            <List.Item>
              {t(`${F}.stepDriver`)}
              <LiveDriver
                label={t(`${F}.rbShiftedDriverBtn`)}
                activeLabel={t(`${F}.rbShiftedDriverActive`)}
                active={isShiftedActive}
                onEnable={configureRbShiftedFrets}
              />
            </List.Item>
            <List.Item>
              {t(`${F}.stepTestSolo`)}
              <LiveFrets rows={[mainRow, soloRow]} />
            </List.Item>
          </LiveSteps>
          <MoreDetail>
            <Text size="sm">{t(`${F}.detailShifted`)}</Text>
            <Text size="sm">{t(`${F}.detailPullUps`)}</Text>
          </MoreDetail>
        </>
      )}

      {/* World Tour slider, through an MPR121 */}
      {wiringMode === 'mpr121' && (
        <>
          <LiveSteps>
            <List.Item>
              {t(`${F}.mpr121StepTraces`)}
              <Image
                mt={6}
                src="/guides/guitar/wt_traces.jpg"
                radius="md"
                alt={t(`${IMAGE_ALT}.wtSliderTraces`)}
              />
            </List.Item>
            <List.Item>
              {t(`${F}.mpr121StepVias`)}
              <Image
                mt={6}
                src="/guides/guitar/wt_vias.jpg"
                radius="md"
                alt={t(`${IMAGE_ALT}.wtSliderVias`)}
              />
            </List.Item>
            <List.Item>
              {t(`${F}.mpr121StepI2c`)}
              <Box mt={6}>
                {pinTable(t(`${F}.thMpr121Pin`), [
                  { wire: t(`${F}.neckVcc`), pin: t(`${F}.pin3v3`) },
                  { wire: t(`${F}.neckGnd`), pin: t(`${F}.pinGnd`) },
                  { wire: t(`${F}.neckSda`), pin: i2cPins.sdaPin },
                  { wire: t(`${F}.neckScl`), pin: i2cPins.sclPin },
                ])}
              </Box>
            </List.Item>
            <List.Item>
              {t(`${F}.mpr121StepDriver`)}
              <LiveDriver
                label={t(`${F}.mpr121DriverBtn`)}
                activeLabel={t(`${F}.mpr121DriverActive`, i2cPins)}
                active={isMpr121Active}
                onEnable={configureMpr121Slider}
                kind="mpr121"
              />
            </List.Item>
            <List.Item>
              {t(`${F}.mpr121StepSlider`)}
              <LiveFrets rows={[sliderRow]} />
            </List.Item>
            <List.Item>
              {t(`${F}.mpr121StepFrets`)}
              <LivePins pins={fretPins} />
            </List.Item>
          </LiveSteps>
          <MoreDetail>
            <Text size="sm">{t(`${F}.detailMpr121`)}</Text>
            <Text size="sm">{t(`${F}.detailGround`)}</Text>
            <Text size="sm">{t(`${F}.detailPullUps`)}</Text>
          </MoreDetail>
        </>
      )}
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${F}.title`)}
      description={t(`${F}.description`)}
      guideContent={guideContent}
      live
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}
