import { IconAlertTriangle, IconPlugConnected } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Badge, Box, List, Stack, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { SignalLabel } from '../components/SignalLabel';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { ensureDriver, findDeviceStatus, findDriver, GuideDriver } from '../guideConfig';
import { GuideStepProps } from '../types';
import { gpPin, IMAGE_ALT, labelWithPin, pinWithLabel } from '../wiringText';

export const PS2_DRIVER: GuideDriver = {
  kind: 'psx',
  pins: ({ psx }) => [psx?.spi?.mosi, psx?.spi?.miso, psx?.spi?.sck, psx?.ackPin, psx?.attPin],
  wire: (device) => {
    const psx = device.psx!;
    psx.spi = { ...psx.spi, mosi: 3, miso: 4, sck: 6, block: 0 };
    psx.ackPin = 7;
    psx.attPin = 10;
  },
};

// The PS2 controller's pins: the driver's own once it's on, which can be changed on the wiring
// step, or the ones it's turned on with
function usePs2Pins() {
  const psx = useConfigStore((state) => findDriver(state, PS2_DRIVER)?.device.psx);
  return {
    mosi: psx?.spi?.mosi ?? 3,
    miso: psx?.spi?.miso ?? 4,
    sck: psx?.spi?.sck ?? 6,
    ack: psx?.ackPin ?? 7,
    att: psx?.attPin ?? 10,
  };
}

// Supplies
export function PS2IntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = 'guides.ps2-adapter.steps.ps2-intro';
  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <GuideList iconColor="blue" items={t(`${S}.supplies`, { returnObjects: true })} />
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

// Wiring the socket and turning its driver on
export function PS2WiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = 'guides.ps2-adapter.steps.ps2-wiring';
  const pins = usePs2Pins();
  // config.devices is only rebuilt on connect, so read live devices from deviceStatus
  const ps2Device = useConfigStore((state) => findDriver(state, PS2_DRIVER));

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepWires`)}
          <Stack gap="sm" my={6}>
            <WireTable
              heading={t(`${S}.thPs2Pin`)}
              rows={(
                [
                  ['sigMiso', 1, 'brown', gpPin(pins.miso)],
                  ['sigMosi', 2, 'orange', gpPin(pins.mosi)],
                  ['sigRumble', 3, 'grey', pinWithLabel(40, 'VBUS')],
                  ['sigGnd', 4, 'black', pinWithLabel(38, 'GND')],
                  ['sigPower', 5, 'red', pinWithLabel(36, '3V3 OUT')],
                  ['sigAtt', 6, 'yellow', gpPin(pins.att)],
                  ['sigSck', 7, 'blue', gpPin(pins.sck)],
                  ['sigAck', 9, 'green', gpPin(pins.ack)],
                ] as const
              ).map(([signal, ps2Pin, colour, pin]) => ({
                key: signal,
                wire: (
                  <SignalLabel colour={colour}>
                    {labelWithPin(t(`${S}.${signal}`), ps2Pin)}
                  </SignalLabel>
                ),
                pin,
              }))}
            />
            <Alert color="red" icon={<IconAlertTriangle size={16} />}>
              {t(`${S}.voltageWarning`)}
            </Alert>
            <Box maw={560}>
              <GuidePhoto
                src="/guides/ps2/ps2-pinout.png"
                alt={t(`${IMAGE_ALT}.ps2PlugPinout`)}
                caption={t(`${S}.plugCaption`)}
              />
            </Box>
          </Stack>
        </List.Item>
        <List.Item>
          {t(`${S}.stepResistors`, { miso: gpPin(pins.miso), ack: gpPin(pins.ack) })}
        </List.Item>
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            kind="psx"
            showFound={false}
            label={t(`${S}.enableDriverBtn`)}
            activeLabel={t(`${S}.driverConfiguredBadge`)}
            active={!!ps2Device}
            onEnable={() => ensureDriver(PS2_DRIVER)}
          />
        </List.Item>
        <List.Item>
          {t(`${S}.stepCheck`)}
          <LiveOnly>
            <Ps2Status />
          </LiveOnly>
        </List.Item>
      </LiveSteps>

      <MoreDetail>
        <Text size="sm">{t(`${S}.detailRumble`)}</Text>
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

// Whether the Pico sees the PS2 controller
function Ps2Status() {
  const { t } = useTranslation();
  const C = 'guides.ps2-adapter.check';
  const connected = useConfigStore((state) => state.connected);
  const ps2Device = useConfigStore((state) => findDeviceStatus(state, 'psx'));
  const cntType = ps2Device?.ps2CntType ?? proto.PS2ControllerType.PS2ControllerTypeUnknown;
  const detected =
    connected && !!ps2Device && cntType !== proto.PS2ControllerType.PS2ControllerTypeUnknown;
  const label = !connected
    ? t('guides.common.picoNotConnected')
    : !ps2Device
      ? t(`${C}.driverMissing`)
      : detected
        ? t(`${C}.controllerDetected`, { type: t(`ps2Cnt.${proto.PS2ControllerType[cntType]}`) })
        : t(`${C}.controllerNone`);
  return (
    <Badge
      size="lg"
      color={detected ? 'teal' : 'gray'}
      variant="light"
      leftSection={<IconPlugConnected size={16} />}
      tt="none"
    >
      {label}
    </Badge>
  );
}

// The same with the test step, where it has to be found for anything else to work
export function Ps2Check() {
  const { t } = useTranslation();
  const C = 'guides.ps2-adapter.check';
  return (
    <Stack gap="xs" align="flex-start">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <Ps2Status />
      <Text size="xs" c="dimmed">
        {t(`${C}.prompt`)}
      </Text>
    </Stack>
  );
}
