import React from 'react';
import { IconAlertTriangle, IconInfoCircle, IconPlugConnected } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Badge, Box, List, SimpleGrid, Stack, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { ensureDriver, findDeviceStatus, findDriver, GuideDriver } from '../guideConfig';
import { TiltStep } from '../guitar/steps/06_TiltStep';
import { GuideStepProps } from '../types';
import { gpPin, IMAGE_ALT, pinWithLabel, signalWithName } from '../wiringText';

export const WII_DRIVER: GuideDriver = {
  kind: 'wii',
  pins: ({ wii }) => [wii?.i2c?.sda, wii?.i2c?.scl],
  wire: (device) => {
    device.wii!.i2c = { ...device.wii!.i2c, sda: 18, scl: 19, block: 1 };
  },
};

// The Wii extension's I2C pins: the driver's own once it's on, which can be changed on the wiring
// step, or the ones it's turned on with
function useWiiPins() {
  const i2c = useConfigStore((state) => findDriver(state, WII_DRIVER)?.device.wii?.i2c);
  return { sda: i2c?.sda ?? 18, scl: i2c?.scl ?? 19 };
}

// Supplies
export function WiiIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = 'guides.wii-adapter.steps.wii-intro';
  const guideContent = (
    <Stack gap="md">
      <Box maw={560}>
        <GuidePhoto
          src="/guides/wii/adaptor.jpg"
          alt={t(`${IMAGE_ALT}.wiiAdapter`)}
          caption={t(`${S}.adapterCaption`)}
        />
      </Box>
      <GuideList iconColor="cyan" items={t(`${S}.supplies`, { returnObjects: true })} />
      <Text size="sm">{t(`${S}.noDisassembly`)}</Text>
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
export function WiiWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = 'guides.wii-adapter.steps.wii-wiring';
  // config.devices is only rebuilt on connect, so read live devices from deviceStatus
  const wiiDevice = useConfigStore((state) => findDriver(state, WII_DRIVER));
  const pins = useWiiPins();

  const guideContent = (
    <LiveSteps>
      <List.Item>
        {t(`${S}.stepWires`)}
        <Stack gap="sm" my={6}>
          <WireTable
            heading={t(`${S}.thWiiPin`)}
            rows={[
              { key: 'vcc', wire: '3.3V (VCC)', pin: pinWithLabel(36, '3V3 OUT') },
              { key: 'gnd', wire: 'GND', pin: pinWithLabel(38, 'GND') },
              { key: 'sda', wire: signalWithName('SDA', 'data'), pin: gpPin(pins.sda) },
              { key: 'scl', wire: signalWithName('SCL', 'clock'), pin: gpPin(pins.scl) },
            ]}
          />
          <Alert color="red" icon={<IconAlertTriangle size={16} />}>
            {t(`${S}.voltageWarning`)}
          </Alert>
          <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
            <GuidePhoto
              src="/guides/wii/wii-ext.jpg"
              alt={t(`${IMAGE_ALT}.wiiExtSocketPins`)}
              caption={t(`${S}.socketCaption`)}
            />
            <GuidePhoto
              src="/guides/wii/wii-ext-pinout.jpg"
              alt={t(`${IMAGE_ALT}.wiiExtPlugPinout`)}
              caption={t(`${S}.plugCaption`, pins)}
            />
          </SimpleGrid>
        </Stack>
      </List.Item>
      <List.Item>{t(`${S}.stepColours`)}</List.Item>
      <List.Item>
        {t(`${S}.stepDriver`)}
        <LiveDriver
          kind="wii"
          showFound={false}
          label={t(`${S}.enableDriverBtn`)}
          activeLabel={t(`${S}.driverConfiguredBadge`, pins)}
          active={!!wiiDevice}
          onEnable={() => ensureDriver(WII_DRIVER)}
        />
      </List.Item>
      <List.Item>
        {t(`${S}.stepCheck`)}
        <LiveOnly>
          <WiiStatus />
        </LiveOnly>
      </List.Item>
    </LiveSteps>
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

// The profile reading a Wii guitar, which the profiles step made if one was picked
export function wiiGuitarProfile(profiles: proto.IProfile[] | null | undefined) {
  return (profiles ?? []).findIndex((profile) =>
    (profile.assignments ?? []).some((list) =>
      (list.assignments ?? []).some((item) => item.wiiExt === proto.WiiExtType.WiiGuitarHeroGuitar)
    )
  );
}

// Step: Tilt. Wii guitars have no tilt sensor of their own, as the Wii Remote in them did that, so
// one goes in the adapter and drives tilt on the Wii guitar's profile
export function WiiTiltStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = 'guides.wii-adapter.steps.wii-tilt';
  const profileIdx = useConfigStore((state) => wiiGuitarProfile(state.config.profiles));
  const currentProfile = useConfigStore((state) => state.currentProfile);
  const connected = useConfigStore((state) => state.connected);

  // The tilt mapping and its live reading are on the profile being edited, so that's the guitar's
  React.useEffect(() => {
    if (profileIdx !== -1 && useConfigStore.getState().currentProfile !== profileIdx) {
      useConfigStore.getState().setActiveProfile(profileIdx.toString(), 0);
    }
  }, [profileIdx]);

  // Without a controller there are no profiles to go by, and the wiring can still be read
  if (connected && profileIdx === -1) {
    return (
      <StepWorkbench
        title={t('guides.direct-pico-guitar.steps.tilt.title')}
        description={t(`${S}.description`)}
        guideContent={
          <Alert color="blue" icon={<IconInfoCircle size={16} />} title={t(`${S}.noGuitarTitle`)}>
            {t(`${S}.noGuitarText`)}
          </Alert>
        }
        isFirstStep={props.isFirstStep}
        isLastStep={props.isLastStep}
        onNext={props.onNext}
        onPrevious={props.onPrevious}
      />
    );
  }
  // Waits for the guitar's profile to be selected, so the step opens on the tilt it already has
  if (connected && currentProfile !== profileIdx) {
    return null;
  }
  return (
    <TiltStep
      {...props}
      note={
        <Alert color="blue" icon={<IconInfoCircle size={16} />} title={t(`${S}.placementTitle`)}>
          {t(`${S}.placementText`)}
        </Alert>
      }
      i2cShared={t(`${S}.i2cShared`)}
    />
  );
}

// Whether the Pico sees the Wii extension
function WiiStatus() {
  const { t } = useTranslation();
  const C = 'guides.wii-adapter.check';
  const connected = useConfigStore((state) => state.connected);
  const wiiDevice = useConfigStore((state) => findDeviceStatus(state, 'wii'));
  const extType = wiiDevice?.wiiExtType ?? proto.WiiExtType.WiiNoExtension;
  const extDetected =
    connected &&
    !!wiiDevice &&
    extType !== proto.WiiExtType.WiiNoExtension &&
    extType !== proto.WiiExtType.WiiNotInitialised;
  const label = !connected
    ? t('guides.common.picoNotConnected')
    : !wiiDevice
      ? t(`${C}.driverMissing`)
      : extDetected
        ? t(`${C}.extDetected`, { type: t(`wiiExt.${proto.WiiExtType[extType]}`) })
        : t(`${C}.extNone`);
  return (
    <Badge
      size="lg"
      color={extDetected ? 'teal' : 'gray'}
      variant="light"
      leftSection={<IconPlugConnected size={16} />}
      tt="none"
    >
      {label}
    </Badge>
  );
}

// The same with the test step, where it has to be found for anything else to work
export function WiiCheck() {
  const { t } = useTranslation();
  const C = 'guides.wii-adapter.check';
  return (
    <Stack gap="xs" align="flex-start">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <WiiStatus />
      <Text size="xs" c="dimmed">
        {t(`${C}.prompt`)}
      </Text>
    </Stack>
  );
}
