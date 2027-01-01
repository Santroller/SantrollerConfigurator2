import { IconAlertTriangle, IconArrowRight, IconPlugConnected, IconUsb } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Alert, Badge, Box, Button, List, Stack, Text, Title } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { StepWorkbench } from '../components/StepWorkbench';
import { SaveAction } from '../finish/testStep';
import { findDeviceStatus, findDriver } from '../guideConfig';
import { GuideStepProps } from '../types';
import { gpPin, IMAGE_ALT } from '../wiringText';
import { ensureUsbHostDevice, USB_HOST_DRIVER, usbHostPins } from './usbHostUtils';
import { UsbPortWires } from './UsbPortWires';

// Supplies
export function UsbHostIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = 'guides.usb-host.steps.usb-intro';
  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <GuideList iconColor="teal" items={t(`${S}.supplies`, { returnObjects: true })} />

      {/* Boards with a USB-A host port already on them, which need a change before hotplug works */}
      <Alert
        color="yellow"
        variant="light"
        icon={<IconAlertTriangle size={16} />}
        title={t(`${S}.waveshareUsbATitle`)}
      >
        <Stack gap="xs">
          <Text size="sm">{t(`${S}.waveshareUsbABody`)}</Text>
          <Box maw={240}>
            <GuidePhoto
              src="/guides/usb/waveshare-rp2350-usb-a-r13.jpg"
              alt={t(`${IMAGE_ALT}.waveshareUsbAR13`)}
              caption={t(`${S}.waveshareUsbACaption`)}
            />
          </Box>
        </Stack>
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

// Wiring the port and turning its driver on
export function UsbHostWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = 'guides.usb-host.steps.usb-wiring';
  const usbHost = useConfigStore((state) => findDriver(state, USB_HOST_DRIVER))?.device.usbHost;
  // The driver's own pins once it's added, which can be changed here, or the ones it's added with
  const pins = usbHostPins(usbHost);

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepWires`)}
          <UsbPortWires dp={gpPin(pins.dp)} dm={gpPin(pins.dm)} />
        </List.Item>
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            kind="usbHost"
            showFound={false}
            label={t(`${S}.enableDriverBtn`)}
            activeLabel={t(`${S}.driverConfiguredBadge`, pins)}
            active={!!usbHost}
            onEnable={ensureUsbHostDevice}
          />
        </List.Item>
        <List.Item>
          {t(`${S}.stepCheck`)}
          <LiveOnly>
            <UsbHostStatus />
          </LiveOnly>
        </List.Item>
      </LiveSteps>

      <MoreDetail>
        <Text size="sm">{t(`${S}.detailPins`)}</Text>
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

// What to plug in so a console accepts the controller
export function UsbHostAuthStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = 'guides.usb-host.steps.usb-auth';
  const hasPort = useConfigStore((state) => !!findDriver(state, USB_HOST_DRIVER));

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <GuideList iconColor="green" items={t(`${S}.consoles`, { returnObjects: true })} />

      <Title order={4}>{t(`${S}.notNeededTitle`)}</Title>
      <GuideList items={t(`${S}.notNeeded`, { returnObjects: true })} />

      <Title order={4}>{t(`${S}.stepsTitle`)}</Title>
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepSave`)}
          <Box my={6}>
            <SaveAction />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepPlugIn`)}
          <LiveOnly>
            <UsbHostStatus />
            {!hasPort && (
              <Text size="sm" c="dimmed">
                {t('guides.usb-host.check.notConfiguredPrompt')}
              </Text>
            )}
          </LiveOnly>
        </List.Item>
        <List.Item>{t(`${S}.stepConsole`)}</List.Item>
        <List.Item>{t(`${S}.stepPlay`)}</List.Item>
      </LiveSteps>

      <Title order={4}>{t(`${S}.troubleTitle`)}</Title>
      <GuideList iconColor="orange" items={t(`${S}.trouble`, { returnObjects: true })} />

      <Text size="sm">{t(`${S}.chip`)}</Text>
      <Button
        size="xs"
        variant="light"
        component={Link}
        to="/guides/xbox-auth"
        rightSection={<IconArrowRight size={14} />}
        style={{ alignSelf: 'flex-start' }}
      >
        {t(`${S}.chipLink`)}
      </Button>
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

// What the Pico sees plugged into its USB port
function UsbHostStatus() {
  const { t } = useTranslation();
  const C = 'guides.usb-host.check';
  const usbHostStatus = useConfigStore((state) => findDeviceStatus(state, 'usbHost'));
  const connected = useConfigStore((state) => state.connected);
  const devices = connected
    ? (Object.values(usbHostStatus?.usbDevices ?? {}) as { name?: string | null }[])
    : [];
  const count = devices.length;
  const hasPort = useConfigStore((state) => !!findDriver(state, USB_HOST_DRIVER));
  const color = !hasPort ? 'gray' : count > 0 ? 'teal' : 'yellow';
  return (
    <Stack gap={4} align="flex-start">
      <Badge
        size="lg"
        color={color}
        variant="light"
        leftSection={count > 0 ? <IconPlugConnected size={16} /> : <IconUsb size={16} />}
        tt="none"
      >
        {!hasPort
          ? t(`${C}.notConfiguredBadge`)
          : count > 0
            ? t(`${C}.detectedBadge`, { count })
            : t(`${C}.waitingBadge`)}
      </Badge>
      {devices.map((device, idx) => (
        <Text key={idx} size="sm">
          {device.name || t(`${C}.unnamedDevice`)}
        </Text>
      ))}
    </Stack>
  );
}

// The same with the test step, where it has to be found for anything else to work
export function UsbHostCheck() {
  const { t } = useTranslation();
  const C = 'guides.usb-host.check';
  const connected = useConfigStore((state) => state.connected);
  const hasPort = useConfigStore((state) => !!findDriver(state, USB_HOST_DRIVER));
  return (
    <Stack gap="xs" align="flex-start">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <UsbHostStatus />
      <Text size="xs" c="dimmed">
        {!hasPort
          ? t(`${C}.notConfiguredPrompt`)
          : connected
            ? t(`${C}.verifyPrompt`)
            : t(`${C}.connectPrompt`)}
      </Text>
    </Stack>
  );
}
