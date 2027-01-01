import { IconBluetooth } from '@tabler/icons-react';
import { Trans, useTranslation } from 'react-i18next';
import { Badge, Box, Group, List, Stack, Text, Title } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideDeviceEditor } from '../components/GuideDeviceEditor';
import { GuideList } from '../components/GuideList';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { PinTable } from '../components/PinTable';
import { StepWorkbench } from '../components/StepWorkbench';
import { findDriver } from '../guideConfig';
import { GuideStepProps } from '../types';
import { ensureUsbHostDevice, USB_HOST_DRIVER, usbHostPins } from '../usb/usbHostUtils';
import { UsbPortWires } from '../usb/UsbPortWires';
import { AdapterSupport, BoardPicker } from '../wireless/wirelessGuideSteps';
import { bluetoothOn, useWirelessBoard } from '../wireless/wirelessSetup';
import { gpPin } from '../wiringText';
import {
  connectedBluetoothControllers,
  ensureBluetoothDevice,
  findBluetooth,
  PAIRING_FAMILIES,
} from './btReceiverSetup';

const P = 'guides.bt-receiver.steps';
const strong = { strong: <strong /> };

// Step 1: What it does and what's needed
export function BtReceiverIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${P}.bt-intro.intro`)}</Text>
      <Title order={4}>{t(`${P}.bt-intro.controllersTitle`)}</Title>
      <GuideList items={t(`${P}.bt-intro.controllers`, { returnObjects: true })} />
      <Title order={4}>{t(`${P}.bt-intro.suppliesTitle`)}</Title>
      <GuideList iconColor="teal" items={t(`${P}.bt-intro.supplies`, { returnObjects: true })} />
    </Stack>
  );

  return (
    <StepWorkbench
      {...props}
      title={t(`${P}.bt-intro.title`)}
      description={t(`${P}.bt-intro.description`)}
      guideContent={guideContent}
    />
  );
}

// Step 2: The radio, either the Pico W's own or a USB adapter on a USB host port
export function BtReceiverHardwareStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const H = `${P}.bt-hardware`;
  const [board] = useWirelessBoard();
  const usbHost = useConfigStore((state) => findDriver(state, USB_HOST_DRIVER));
  const pins = usbHostPins(usbHost?.device.usbHost);
  const dongle = board === 'plain';
  const ready = useConfigStore((state) => bluetoothOn(state, board));

  const add = () => {
    if (dongle) {
      ensureUsbHostDevice();
    }
    ensureBluetoothDevice();
  };

  const guideContent = (
    <Stack gap="md">
      <BoardPicker />
      {board === 'wireless' && (
        <LiveSteps>
          <List.Item>
            {t(`${H}.stepRadio`)}
            <LiveDriver
              label={t(`${H}.enableBtn`)}
              activeLabel={t(`${H}.activeBadge`)}
              active={ready}
              onEnable={add}
            />
          </List.Item>
        </LiveSteps>
      )}
      {dongle && (
        <LiveSteps>
          <List.Item>
            {t(`${H}.stepWires`)}
            <UsbPortWires dp={gpPin(pins.dp)} dm={gpPin(pins.dm)} />
          </List.Item>
          <List.Item>
            {t(`${H}.stepDrivers`)}
            <LiveDriver
              kind="usbHost"
              showFound={false}
              label={t(`${H}.enableDongleBtn`)}
              activeLabel={t(`${H}.activeDongleBadge`, pins)}
              active={ready}
              onEnable={add}
            />
          </List.Item>
          <List.Item>
            {t(`${H}.stepDongle`)}
            <AdapterSupport />
          </List.Item>
        </LiveSteps>
      )}
    </Stack>
  );

  return (
    <StepWorkbench
      {...props}
      title={t(`${H}.title`)}
      description={t(`${H}.description`)}
      guideContent={guideContent}
      live
    />
  );
}

// Step 3: Putting each kind of controller into pairing mode, then scanning for it
export function BtReceiverPairStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.bt-pair`;
  const bluetooth = useConfigStore(findBluetooth);

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepMode`)}
          <Box my={6}>
            <PinTable
              headings={[t(`${S}.controllerHeader`), t(`${S}.howHeader`)]}
              rows={PAIRING_FAMILIES.map((family) => ({
                key: family,
                cells: [
                  t(`${S}.families.${family}.name`),
                  <Trans i18nKey={`${S}.families.${family}.how`} components={strong} />,
                ],
              }))}
            />
          </Box>
        </List.Item>
        <List.Item>
          <Trans i18nKey={`${S}.stepScan`} components={strong} />
          {/* The Bluetooth card from the Devices page, with its pairing button pin, scan and paired
              list */}
          <LiveOnly>
            {bluetooth ? (
              <GuideDeviceEditor kind="bt" />
            ) : (
              <Text size="sm" c="dimmed">
                {t(`${S}.noDriver`)}
              </Text>
            )}
          </LiveOnly>
        </List.Item>
        <List.Item>{t(`${S}.stepPaired`)}</List.Item>
      </LiveSteps>
      <Text size="sm" c="dimmed">
        {t(`${S}.reconnect`)}
      </Text>
    </Stack>
  );

  return (
    <StepWorkbench
      {...props}
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      live
    />
  );
}

// The controllers connected over Bluetooth right now, shown alongside the test step
export function BtReceiverCheck() {
  const { t } = useTranslation();
  const C = 'guides.bt-receiver.check';
  const connected = useConfigStore((state) => state.connected);
  const bluetooth = useConfigStore(findBluetooth);
  const controllers = connectedBluetoothControllers(bluetooth);
  const status = !connected
    ? t('guides.common.picoNotConnected')
    : !bluetooth
      ? t(`${C}.driverMissing`)
      : !bluetooth.connected
        ? t(`${C}.noAdapter`)
        : controllers.length > 0
          ? t(`${C}.connectedCount`, { count: controllers.length })
          : t(`${C}.noControllers`);
  return (
    <Stack gap="xs">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <Badge
        size="lg"
        color={controllers.length > 0 ? 'teal' : bluetooth?.connected ? 'yellow' : 'gray'}
        variant="light"
        leftSection={<IconBluetooth size={16} />}
        tt="none"
      >
        {status}
      </Badge>
      {controllers.map((controller) => (
        <Group key={controller.id} justify="space-between" gap="xs">
          <Text size="sm">{controller.name || '-'}</Text>
          <Badge size="sm" variant="outline" tt="none">
            {controller.subtype === proto.SubType.Unknown
              ? t('devices.bluetooth_detecting_type')
              : t(`subType.${proto.SubType[controller.subtype]}`)}
          </Badge>
        </Group>
      ))}
      <Text size="xs" c="dimmed">
        {t(`${C}.prompt`)}
      </Text>
    </Stack>
  );
}
