import { IconAlertTriangle, IconMusic } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Badge, Box, List, Stack, Text } from '@mantine/core';
import {
  ConfigState,
  DeviceStatus,
  useConfigStore,
} from '@/components/SettingsContext/SettingsContext';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import { LiveDriver, LiveOnly, LivePins } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { findDriver } from '../guideConfig';
import { GuideStepProps } from '../types';
import { gpPin, labelWithPin } from '../wiringText';
import {
  addBhDrumDriver,
  BH_BUTTONS,
  BH_DRIVER,
  BH_I2C,
  findBhDrum,
  isBhDrumConfigured,
} from './bhDrumSetup';

const P = 'guides.bh-drums.steps';

interface BrainLiveProps {
  // Translation prefix of the guide's check, which holds the status labels
  prefix: string;
}

/** Pico / driver / brain detection status for a MIDI drum brain device */
export function BrainStatusBadge({
  prefix,
  findBrain,
}: BrainLiveProps & { findBrain: (state: ConfigState) => DeviceStatus | undefined }) {
  const { t } = useTranslation();
  const connected = useConfigStore((state) => state.connected);
  const brain = useConfigStore(findBrain);
  const detected = connected && brain?.connected;
  const status = !connected
    ? t('guides.common.picoNotConnected')
    : !brain
      ? t(`${prefix}.driverNotAdded`)
      : brain.connected
        ? t(`${prefix}.brainDetected`)
        : t(`${prefix}.brainNotDetected`);
  return (
    <Badge
      size="lg"
      color={detected ? 'teal' : brain && connected ? 'orange' : 'gray'}
      variant="light"
      leftSection={<IconMusic size={16} />}
      tt="none"
    >
      {status}
    </Badge>
  );
}

// The brain's I2C pins: the driver's own once it's added, which can be changed on the wiring step,
// or the ones it's added with
function useBhPins() {
  const i2c = useConfigStore((state) => findDriver(state, BH_DRIVER)?.device.bhDrum?.i2c);
  return { sda: i2c?.sda ?? BH_I2C.sda, scl: i2c?.scl ?? BH_I2C.scl };
}

// Supplies
export function BhDrumIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.bh-intro`;
  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <GuideList iconColor="orange" items={t(`${S}.supplies`, { returnObjects: true })} />
      <Alert color="orange" icon={<IconAlertTriangle size={16} />}>
        {t(`${S}.warning`)}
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

// Wiring the drum chip and turning its driver on
export function BhDrumWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.bh-wiring`;
  const pins = useBhPins();
  const configured = useConfigStore(isBhDrumConfigured);

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepRemove`)}
          <Box my={6} maw={560}>
            <GuidePhoto
              src="/guides/drums/bh_microcontroller_board_removal.jpg"
              alt={t(`${S}.removalPhotoCaption`)}
              caption={t(`${S}.removalPhotoCaption`)}
            />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepWires`)}
          <Stack gap="sm" my={6}>
            <WireTable
              heading={t(`${S}.thConnector`)}
              rows={[
                { key: 'v', wire: '+V', pin: labelWithPin('3V3(OUT)', 36) },
                { key: 'data', wire: 'DATA', pin: gpPin(pins.sda) },
                { key: 'clk', wire: 'CLK', pin: gpPin(pins.scl) },
                { key: '0v', wire: '0V', pin: labelWithPin('GND', 38) },
              ]}
            />
            <Box maw={560}>
              <GuidePhoto
                src="/guides/drums/bh_mainboard_annotated.jpg"
                alt={t(`${S}.mainBoardPhotoCaption`)}
                caption={t(`${S}.mainBoardPhotoCaption`)}
              />
            </Box>
            <Alert color="orange" icon={<IconAlertTriangle size={16} />}>
              {t(`${S}.leave`)}
            </Alert>
          </Stack>
        </List.Item>
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            kind="bhDrum"
            showFound={false}
            label={t(`${S}.addDriverBtn`)}
            activeLabel={t(`${S}.driverAdded`)}
            active={configured}
            onEnable={addBhDrumDriver}
          />
        </List.Item>
        <List.Item>
          {t(`${S}.stepCheck`)}
          <LiveOnly>
            <BrainStatusBadge prefix="guides.bh-drums.check" findBrain={findBhDrum} />
          </LiveOnly>
        </List.Item>
      </LiveSteps>

      <MoreDetail>
        <Text size="sm">{t(`${S}.detailLeds`)}</Text>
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

// Wiring the brain's own buttons, which the drum chip doesn't read
export function BhDrumButtonsStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.bh-buttons`;
  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>{t(`${S}.stepCommon`)}</List.Item>
        <List.Item>
          {t(`${S}.stepButtons`)}
          <LivePins
            hint={t(`${S}.pinsHint`)}
            pins={BH_BUTTONS.map(({ key, pad, target, color, pin }) => ({
              label: `${t(`${S}.button.${key}`)} (${pad})`,
              target,
              color,
              pin,
            }))}
          />
        </List.Item>
      </LiveSteps>

      <MoreDetail>
        <GuideList items={t(`${S}.detailHeaders`, { returnObjects: true })} />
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

// Whether the Pico sees the drum brain, shown alongside the test step
export function BhDrumCheck() {
  const { t } = useTranslation();
  const pins = useBhPins();
  const C = 'guides.bh-drums.check';
  return (
    <Stack gap="xs">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <BrainStatusBadge prefix={C} findBrain={findBhDrum} />
      <Text size="sm" fw={600} mt="xs">
        {t('guides.common.tipsTitle')}
      </Text>
      <Text size="xs">{t(`${C}.tipsText`, pins)}</Text>
    </Stack>
  );
}
