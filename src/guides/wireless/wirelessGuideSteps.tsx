import React from 'react';
import {
  IconAlertTriangle,
  IconBattery,
  IconBluetooth,
  IconInfoCircle,
  IconMoon,
} from '@tabler/icons-react';
import { Trans, useTranslation } from 'react-i18next';
import {
  Alert,
  Badge,
  Box,
  Group,
  List,
  NumberInput,
  Progress,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { InactivitySettings } from '@/components/Inputs/InactivitySettings';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideChoice } from '../components/GuideChoice';
import { GuideList } from '../components/GuideList';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { PinTable } from '../components/PinTable';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { SaveAction } from '../finish/testStep';
import { findDeviceStatus, findDriver } from '../guideConfig';
import { GuideStepProps } from '../types';
import { ensureUsbHostDevice, USB_HOST_DRIVER, usbHostPins } from '../usb/usbHostUtils';
import { UsbPortWires } from '../usb/UsbPortWires';
import { gpPin, labelWithPin, pinWithLabel } from '../wiringText';
import {
  addAdcBattery,
  addFuelGauge,
  BatterySensor,
  bluetoothOn,
  boardChip,
  enableBluetoothOutput,
  findFuelGauge,
  fuelGaugeConflicts,
  GAUGE_I2C,
  profileBluetoothMode,
  profileHasBluetoothOutput,
  sleepConfigured,
  useWirelessBoard,
} from './wirelessSetup';

const P = 'guides.wireless.steps';
const B = 'guides.wireless.board';

// The firmware can't report whether the wireless chip is fitted, so the user picks their board
export function BoardPicker() {
  const { t } = useTranslation();
  const [board, setBoard] = useWirelessBoard();
  const connected = useConfigStore((state) => state.connected);
  const type = useConfigStore((state) => state.type);
  const chip = connected ? boardChip(type) : undefined;

  return (
    <Stack gap="xs">
      <GuideChoice
        label={t(`${B}.title`)}
        value={board}
        onChange={setBoard}
        options={[
          { value: 'wireless', label: t(`${B}.wireless`) },
          { value: 'plain', label: t(`${B}.plain`) },
        ]}
        hint={
          <>
            {t(`${B}.identify`)}{' '}
            {chip &&
              t(`${B}.chip`, {
                chip: t(chip === 'rp2350' ? `${B}.chipRp2350` : `${B}.chipRp2040`),
              })}
          </>
        }
      />
      {board === 'plain' && (
        <Alert color="blue" variant="light" icon={<IconInfoCircle size={16} />}>
          {t(`${B}.plainNote`)}
        </Alert>
      )}
      {board == null && (
        <Text size="sm" c="yellow">
          {t(`${B}.unknownPrompt`)}
        </Text>
      )}
    </Stack>
  );
}

// Which USB Bluetooth adapters work
export function AdapterSupport() {
  return (
    <Alert color="orange" variant="light" my={6} icon={<IconAlertTriangle size={16} />}>
      <Trans
        i18nKey="guides.bt-receiver.steps.bt-hardware.dongleSupport"
        components={{ strong: <strong /> }}
      />
    </Alert>
  );
}

// The board picked for the whole guide, above its sections
export function WirelessBoardHeader() {
  return (
    <Box mb="md">
      <BoardPicker />
    </Box>
  );
}

// Supplies, overview & LiPo safety
export function WirelessIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.wireless-intro`;
  const [board] = useWirelessBoard();
  const list = (key: string) => t(`${S}.${key}`, { returnObjects: true }) as string[];

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>

      <Title order={4}>{t(`${S}.getTitle`)}</Title>
      <GuideList
        iconColor="blue"
        icon={<IconBluetooth size={12} />}
        items={t(`${S}.getList`, { returnObjects: true })}
      />
      <Alert color="blue" variant="light" icon={<IconInfoCircle size={16} />}>
        {t(`${S}.consoleNote`)}
      </Alert>

      <Title order={4}>{t('guides.common.suppliesTitle')}</Title>
      <GuideList
        iconColor="teal"
        items={[
          ...list(board === 'plain' ? 'suppliesPlain' : 'suppliesWireless'),
          ...list('supplies'),
        ]}
      />
      <Text size="sm">{t(`${S}.usbAccess`)}</Text>

      <Alert
        color="red"
        variant="light"
        title={t(`${S}.safetyTitle`)}
        icon={<IconAlertTriangle size={16} />}
      >
        <GuideList
          iconColor="red"
          icon={<IconAlertTriangle size={12} />}
          items={t(`${S}.safetyList`, { returnObjects: true })}
        />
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

function AdcBatterySettings({ id }: { id: string }) {
  const { t } = useTranslation();
  const S = `${P}.wireless-battery`;
  const battery = useConfigStore((state) => state.deviceStatus[id]?.device.adcBattery);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  if (!battery) {
    return null;
  }
  const update = (changes: Partial<proto.IAdcBatteryDevice>) =>
    updateDevice({ deviceid: parseInt(id, 10), adcBattery: { ...battery, ...changes } }, id);
  return (
    <Group grow maw={420}>
      <NumberInput
        size="xs"
        label={t(`${S}.emptyLabel`)}
        suffix=" mV"
        min={0}
        value={battery.emptyMv}
        onChange={(val) => update({ emptyMv: Number(val) || 0 })}
      />
      <NumberInput
        size="xs"
        label={t(`${S}.fullLabel`)}
        suffix=" mV"
        min={0}
        value={battery.fullMv}
        onChange={(val) => update({ fullMv: Number(val) || 0 })}
      />
    </Group>
  );
}

// Charger, diode & VSYS wiring, and battery level sensing
export function WirelessBatteryStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.wireless-battery`;
  const adc = useConfigStore((state) => findDeviceStatus(state, 'adcBattery'));
  const gauge = useConfigStore(findFuelGauge);
  const hasBt = useConfigStore((state) => !!findDeviceStatus(state, 'bt'));
  const deviceStatus = useConfigStore((state) => state.deviceStatus);
  const profiles = useConfigStore((state) => state.config.profiles);
  const [board] = useWirelessBoard();
  const [sensor, setSensor] = React.useState<BatterySensor>(gauge && !adc ? 'max1704x' : 'adc');
  const conflicts = React.useMemo(
    () => fuelGaugeConflicts(deviceStatus, profiles),
    [deviceStatus, profiles]
  );
  // The gauge's own pins once it's added, which can be changed here, or the ones it's added with
  const gaugePins = gauge?.device.max1704x?.i2c ?? GAUGE_I2C;
  const gaugeBlocked = !!adc || (!gauge && conflicts.length > 0);

  const guideContent = (
    <Stack gap="md">
      <Alert color="red" variant="light" icon={<IconAlertTriangle size={16} />}>
        {t(`${S}.warning`)}
      </Alert>
      <LiveSteps>
        <List.Item>{t(`${S}.stepBattery`)}</List.Item>
        <List.Item>
          {t(`${S}.stepPower`)}
          <Box my={6}>
            <PinTable
              headings={[t(`${S}.thFrom`), t(`${S}.thTo`)]}
              rows={[
                { key: 'out', cells: [t(`${S}.chargerOut`), t(`${S}.diodePlain`)] },
                { key: 'diode', cells: [t(`${S}.diodeStripe`), pinWithLabel(39, 'VSYS')] },
                { key: 'gnd', cells: [t(`${S}.chargerGnd`), pinWithLabel(38, 'GND')] },
              ]}
            />
          </Box>
          {t(`${S}.switchNote`)}
        </List.Item>
        <List.Item>{t(`${S}.stepMeasure`)}</List.Item>
        <List.Item>
          {t(`${S}.stepSensor`)}
          <Stack gap="xs" my={6}>
            <GuideChoice
              label={t(`${S}.sensorTitle`)}
              value={sensor}
              onChange={setSensor}
              options={[
                { value: 'adc', label: t(`${S}.sensorAdc`) },
                { value: 'max1704x', label: t(`${S}.sensorGauge`) },
              ]}
              hint={t(sensor === 'adc' ? `${S}.adcHint` : `${S}.gaugeHint`)}
            />
            {sensor === 'adc' ? (
              <>
                <LiveDriver
                  label={t(`${S}.addAdcBtn`)}
                  activeLabel={t(`${S}.adcAdded`, { pin: adc?.device.adcBattery?.pin })}
                  active={!!adc}
                  onEnable={addAdcBattery}
                  disabled={!!gauge}
                />
                <LiveOnly>
                  {adc ? (
                    <AdcBatterySettings id={adc.id} />
                  ) : (
                    gauge && (
                      <Text size="sm" c="yellow">
                        {t(`${S}.otherSensorGauge`)}
                      </Text>
                    )
                  )}
                </LiveOnly>
                {board !== 'plain' && !hasBt && (
                  <Text size="sm" c="dimmed">
                    {t(`${S}.adcPicoW`)}
                  </Text>
                )}
              </>
            ) : (
              <>
                <WireTable
                  heading={t(`${S}.thGauge`)}
                  rows={[
                    { key: 'sda', wire: 'SDA', pin: gpPin(gaugePins.sda) },
                    { key: 'scl', wire: 'SCL', pin: gpPin(gaugePins.scl) },
                    { key: 'gnd', wire: 'GND', pin: labelWithPin('GND', 38) },
                  ]}
                />
                <Alert color="orange" variant="light" icon={<IconAlertTriangle size={16} />}>
                  {t(`${S}.gaugePullups`)}
                </Alert>
                <LiveDriver
                  kind="max1704x"
                  label={t(`${S}.addGaugeBtn`)}
                  activeLabel={t(`${S}.gaugeAdded`, { sda: gaugePins.sda, scl: gaugePins.scl })}
                  active={!!gauge}
                  onEnable={addFuelGauge}
                  disabled={gaugeBlocked}
                />
                <LiveOnly>
                  {!gauge && gaugeBlocked && (
                    <Text size="sm" c="yellow">
                      {adc
                        ? t(`${S}.otherSensorAdc`)
                        : t(`${S}.gaugeConflict`, {
                            ...GAUGE_I2C,
                            conflicts: conflicts.join(', '),
                          })}
                    </Text>
                  )}
                </LiveOnly>
              </>
            )}
          </Stack>
        </List.Item>
      </LiveSteps>
      <MoreDetail>
        <Text size="sm">{t(`${S}.detailDiode`)}</Text>
        <Text size="sm">{t(`${S}.detailCharging`)}</Text>
        <Text size="sm">{t(`${S}.detailAdc`)}</Text>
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

// Bluetooth radio, Bluetooth output on the profile, and pairing
export function WirelessBluetoothStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.wireless-bluetooth`;
  const hasOutput = useConfigStore(profileHasBluetoothOutput);
  const mode = useConfigStore(profileBluetoothMode);
  const profileName = useConfigStore(
    (state) => state.config.profiles?.[state.currentProfile]?.opts?.name ?? ''
  );
  const [board] = useWirelessBoard();
  const adapter = board === 'plain';
  const on = useConfigStore((state) => bluetoothOn(state, board));
  const usbHost = useConfigStore((state) => findDriver(state, USB_HOST_DRIVER));
  const pins = usbHostPins(usbHost?.device.usbHost);

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        {adapter && (
          <List.Item>
            {t(`${S}.stepBoost`)}
            <Alert color="red" variant="light" my={6} icon={<IconAlertTriangle size={16} />}>
              {t(`${S}.boostWarning`)}
            </Alert>
          </List.Item>
        )}
        {adapter && (
          <List.Item>
            {t(`${S}.stepSocket`)}
            <UsbPortWires dp={gpPin(pins.dp)} dm={gpPin(pins.dm)} power={t(`${S}.boostOut`)} />
          </List.Item>
        )}
        <List.Item>
          {t(adapter ? `${S}.stepEnableAdapter` : `${S}.stepEnable`)}
          <LiveDriver
            kind={adapter ? 'usbHost' : undefined}
            showFound={false}
            label={t(adapter ? `${S}.enableAdapterBtn` : `${S}.enableBtn`)}
            activeLabel={t(
              mode === proto.BluetoothMode.BTWiimote
                ? `${S}.outputBadgeWiimote`
                : mode === proto.BluetoothMode.BTClassic
                  ? `${S}.outputBadgeClassic`
                  : `${S}.outputBadge`
            )}
            active={on && hasOutput}
            onEnable={() => {
              if (adapter) {
                ensureUsbHostDevice();
              }
              enableBluetoothOutput();
            }}
            disabled={board == null}
          />
          <LiveOnly>
            {profileName && (
              <Text size="sm" c="dimmed">
                {t(`${S}.profileNote`, { profile: profileName })}
              </Text>
            )}
          </LiveOnly>
        </List.Item>
        {adapter && (
          <List.Item>
            {t('guides.bt-receiver.steps.bt-hardware.stepDongle')}
            <AdapterSupport />
          </List.Item>
        )}
        <List.Item>{t(`${S}.stepPair`)}</List.Item>
      </LiveSteps>
      <Text size="sm">{t(`${S}.reconnect`)}</Text>
      <Text size="sm">{t(`${S}.pairFails`)}</Text>
      <MoreDetail>
        {adapter && <Text size="sm">{t(`${S}.detailAdapter`)}</Text>}
        <Text size="sm">{t(`${S}.howText`)}</Text>
        <Text size="sm">{t(`${S}.syncNote`)}</Text>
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

function BluetoothTimeout({ id }: { id: string }) {
  const { t } = useTranslation();
  const bt = useConfigStore((state) => state.deviceStatus[id]?.device.bt);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  if (!bt) {
    return null;
  }
  return (
    <NumberInput
      label={t('devices.bluetooth_timeout.label')}
      description={t('devices.bluetooth_timeout.description')}
      suffix=" s"
      min={0}
      value={bt.timeoutSec ?? 0}
      onChange={(val) =>
        updateDevice(
          { deviceid: parseInt(id, 10), bt: { ...bt, timeoutSec: Number(val) || 0 } },
          id
        )
      }
    />
  );
}

// Bluetooth timeout, sleep and LED timeout
export function WirelessPowerStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.wireless-power`;
  const bt = useConfigStore((state) => findDeviceStatus(state, 'bt'));
  const sleeping = useConfigStore(sleepConfigured);
  const inactivity = useConfigStore((state) => state.config.inactivity);

  const guideContent = (
    <Stack gap="md">
      <Title order={4}>{t(`${S}.btTitle`)}</Title>
      <Text size="sm">{t(`${S}.btText`)}</Text>
      <LiveOnly>
        {bt ? (
          <Box maw={420}>
            <BluetoothTimeout id={bt.id} />
          </Box>
        ) : (
          <Text size="sm" c="dimmed">
            {t(`${S}.btMissing`)}
          </Text>
        )}
      </LiveOnly>

      <Title order={4}>{t(`${S}.inactivityTitle`)}</Title>
      <Text size="sm">{t(`${S}.sleepText`)}</Text>
      <Text size="sm">{t(`${S}.wakeTip`)}</Text>
      <LiveOnly>
        <Stack gap="sm" align="flex-start">
          <Badge
            color={sleeping ? 'teal' : 'gray'}
            variant="light"
            tt="none"
            leftSection={<IconMoon size={14} />}
          >
            {sleeping
              ? t(`${S}.sleepActive`, {
                  seconds: inactivity?.sleepTimeoutSec,
                  pin: inactivity?.wakePin,
                })
              : t(`${S}.sleepInactive`)}
          </Badge>
          <Box maw={420} w="100%">
            <InactivitySettings />
          </Box>
        </Stack>
      </LiveOnly>

      <MoreDetail>
        <Text size="sm">{t(`${S}.powerMgmtText`)}</Text>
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

function BatteryStatus() {
  const { t } = useTranslation();
  const S = `${P}.wireless-test`;
  const adc = useConfigStore((state) => findDeviceStatus(state, 'adcBattery'));
  const gauge = useConfigStore((state) => findDeviceStatus(state, 'max1704x'));
  const status = adc ?? gauge;

  if (!status) {
    return (
      <Badge color="gray" variant="light" leftSection={<IconBattery size={14} />}>
        {t(`${S}.batteryNone`)}
      </Badge>
    );
  }
  // The fuel gauge reports whether it answered on I2C as its connected state
  if (!adc && !status.connected) {
    return (
      <Badge color="red" variant="light" leftSection={<IconAlertTriangle size={14} />}>
        {t(`${S}.gaugeMissing`)}
      </Badge>
    );
  }
  if (status.battery == null) {
    return (
      <Badge color="yellow" variant="light" leftSection={<IconBattery size={14} />}>
        {t(`${S}.batteryWaiting`)}
      </Badge>
    );
  }
  const level = status.battery;
  return (
    <Stack gap={4}>
      <Text size="sm" fw={600}>
        {t(`${S}.batteryLevel`, { level })}
      </Text>
      <Progress
        value={level}
        color={level > 50 ? 'teal' : level > 20 ? 'yellow' : 'red'}
        size="lg"
        radius="sm"
      />
    </Stack>
  );
}

function BluetoothStatus() {
  const { t } = useTranslation();
  const S = `${P}.wireless-test`;
  const bt = useConfigStore((state) => findDeviceStatus(state, 'bt'));
  const hasOutput = useConfigStore(profileHasBluetoothOutput);

  if (!bt) {
    return (
      <Badge color="gray" variant="light" leftSection={<IconBluetooth size={14} />}>
        {t(`${S}.btNone`)}
      </Badge>
    );
  }
  if (!bt.connected) {
    return (
      <Badge color="red" variant="light" leftSection={<IconAlertTriangle size={14} />}>
        {t(`${S}.btStackDown`)}
      </Badge>
    );
  }
  return (
    <Stack gap={4}>
      {!hasOutput && (
        <Badge color="yellow" variant="light" leftSection={<IconAlertTriangle size={14} />}>
          {t(`${S}.btNoOutput`)}
        </Badge>
      )}
      <Badge
        color={bt.hostConnected ? 'teal' : 'blue'}
        variant="light"
        leftSection={<IconBluetooth size={14} />}
      >
        {bt.hostConnected ? t(`${S}.btHostConnected`) : t(`${S}.btAdvertising`)}
      </Badge>
      <Text size="xs" c="dimmed">
        {t(`${S}.hostNote`)}
      </Text>
    </Stack>
  );
}

// Live battery / Bluetooth status and save
export function WirelessTestStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.wireless-test`;

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepBattery`)}
          <LiveOnly>
            <Box maw={420}>
              <BatteryStatus />
            </Box>
          </LiveOnly>
        </List.Item>
        <List.Item>
          {t(`${S}.stepBluetooth`)}
          <LiveOnly>
            <BluetoothStatus />
          </LiveOnly>
        </List.Item>
        <List.Item>
          {t(`${S}.stepSave`)}
          <Box my={6}>
            <SaveAction />
          </Box>
        </List.Item>
        <List.Item>{t(`${S}.stepUnplug`)}</List.Item>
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
