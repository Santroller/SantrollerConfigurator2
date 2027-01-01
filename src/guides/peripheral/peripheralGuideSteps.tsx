import { useState } from 'react';
import {
  IconAlertTriangle,
  IconCpu,
  IconDownload,
  IconPlugConnected,
  IconPlugConnectedX,
  IconRefresh,
} from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import {
  Alert,
  Badge,
  Box,
  Button,
  Group,
  List,
  Progress,
  Select,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { PeripheralFlashButton } from '@/components/Devices/PeripheralFlashButton';
import {
  downloadPeripheralUf2,
  mainIsPico2,
  peripheralBootValid,
} from '@/components/Devices/peripheralUf2';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideList } from '../components/GuideList';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { PinTable } from '../components/PinTable';
import { StepWorkbench } from '../components/StepWorkbench';
import { SaveAction } from '../finish/testStep';
import { GuideStepProps } from '../types';
import { gpPin, pinWithLabel } from '../wiringText';
import {
  ensurePeripheralDevice,
  findPeripheral,
  findWiredPeripheral,
  HEADER_PINS,
  HEADER_SDA_PINS,
  pickMainI2c,
  usePeripheralBootPins,
} from './peripheralSetup';

const P = 'guides.peripheral-pico.steps';

const addressHex = (address: number | null | undefined) => `0x${(address || 0x75).toString(16)}`;

function usePeripheral() {
  return useConfigStore(findPeripheral);
}

// Step 1: what a secondary Pico is for, and what's needed
export function PeripheralIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.periph-intro`;

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>

      <Title order={4}>{t(`${S}.usesTitle`)}</Title>
      <GuideList iconColor="blue" items={t(`${S}.uses`, { returnObjects: true })} />

      <Title order={4}>{t('guides.common.suppliesTitle')}</Title>
      <GuideList iconColor="teal" items={t(`${S}.supplies`, { returnObjects: true })} />

      <MoreDetail>
        <Text size="sm">{t(`${S}.limitsBody`)}</Text>
      </MoreDetail>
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

// Step 2: flash the secondary Pico with the peripheral UF2
export function PeripheralFlashStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.periph-flash`;
  const { pins, setPins } = usePeripheralBootPins();
  const mainType = useConfigStore((state) => (state.connected ? state.type : undefined));
  // The secondary Pico is usually the same chip as the main one
  const pico2 = pins.pico2 ?? mainIsPico2(mainType);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(false);
  const valid = peripheralBootValid(pins);

  const handleDownload = async () => {
    setDownloading(true);
    setError(false);
    try {
      await downloadPeripheralUf2({ ...pins, pico2 });
    } catch {
      setError(true);
    } finally {
      setDownloading(false);
    }
  };

  const guideContent = (
    // The secondary Pico is flashed on its own, so none of this needs the main one connected
    <Stack gap="md" maw={900} data-guide-choice>
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepPins`)}
          <Stack gap="sm" my={6} maw={420}>
            <Select
              label={t('peripherals.target_board')}
              value={pico2 ? 'pico2' : 'pico1'}
              onChange={(value) => setPins({ pico2: value === 'pico2' })}
              allowDeselect={false}
              data={[
                { value: 'pico1', label: 'Raspberry Pi Pico 1 (RP2040)' },
                { value: 'pico2', label: 'Raspberry Pi Pico 2 (RP2350)' },
              ]}
            />
            <Select
              label={t(`${S}.busLabel`)}
              description={t(`${S}.busDesc`)}
              value={String(pins.sda)}
              onChange={(value) => {
                const sda = Number(value);
                // Keep the ID pin off the bus
                const idPin = pins.idPin === sda || pins.idPin === sda + 1 ? -1 : pins.idPin;
                setPins({ sda, scl: sda + 1, idPin });
              }}
              allowDeselect={false}
              data={HEADER_SDA_PINS.map((sda) => ({
                value: String(sda),
                label: t(`${S}.busOption`, { sda, scl: sda + 1 }),
              }))}
            />
            <Select
              label={t('peripherals.id_pin')}
              description={t(`${S}.idDesc`)}
              value={String(pins.idPin)}
              onChange={(value) => setPins({ idPin: Number(value) })}
              allowDeselect={false}
              data={[
                { value: '-1', label: t(`${S}.idNone`) },
                ...HEADER_PINS.filter((pin) => pin !== pins.sda && pin !== pins.scl).map((pin) => ({
                  value: String(pin),
                  label: `GP${pin}`,
                })),
              ]}
            />
          </Stack>
        </List.Item>
        <List.Item>{t(`${S}.stepBootsel`)}</List.Item>
        <List.Item>
          {t(`${S}.stepFlash`)}
          <Stack gap="sm" my={6} align="flex-start">
            <Button
              size="sm"
              leftSection={<IconDownload size={16} />}
              onClick={handleDownload}
              loading={downloading}
              disabled={!valid}
            >
              {t('peripherals.download_uf2')}
            </Button>
            {error && (
              <Text size="sm" c="red">
                {t(`${S}.downloadError`)}
              </Text>
            )}
            <PeripheralFlashButton pins={{ ...pins, pico2 }} disabled={!valid} />
          </Stack>
        </List.Item>
        <List.Item>{t(`${S}.stepUnplug`)}</List.Item>
      </LiveSteps>
      <Text size="sm">{t(`${S}.trouble`)}</Text>
      <MoreDetail>
        <Text size="sm">{t(`${S}.onceBody`)}</Text>
      </MoreDetail>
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

// Step 3: wire the two Picos together and add the peripheral on the main one
// power: what links the two Picos' power. VSYS by default, as each Pico's VSYS diode keeps either
// one safe on USB. The hub guide uses VBUS, so the USB socket on the secondary Pico gets the full 5V
export function PeripheralWiringStep({
  power = 'vsys',
  ...props
}: GuideStepProps & { power?: 'vsys' | 'vbus' }) {
  const { t } = useTranslation();
  const S = `${P}.periph-wiring`;
  const peripheral = useConfigStore(findWiredPeripheral);
  const boot = usePeripheralBootPins((state) => state.pins);
  // The main Pico's pins once they're set, which can be changed here, or the ones it's added with
  const preview = useConfigStore(useShallow(pickMainI2c));
  const mainI2c = peripheral?.device.peripheral?.i2c ?? preview;
  const address = peripheral?.device.peripheral?.address;
  // Without an ID pin there's nothing to wire for it, and the secondary Pico is always on 0x75
  const hasIdPin = boot.idPin >= 0;
  const secId = hasIdPin ? gpPin(boot.idPin) : '';
  const powerPin = power === 'vbus' ? pinWithLabel(40, 'VBUS') : pinWithLabel(39, 'VSYS');

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepWires`)}
          <Stack gap="sm" my={6}>
            <PinTable
              headings={[t('guides.common.thSignal'), t(`${S}.thMain`), t(`${S}.thSecondary`)]}
              rows={[
                { key: 'sda', cells: ['SDA', gpPin(mainI2c.sda), gpPin(boot.sda)] },
                { key: 'scl', cells: ['SCL', gpPin(mainI2c.scl), gpPin(boot.scl)] },
                { key: 'gnd', cells: ['GND', pinWithLabel(38, 'GND'), pinWithLabel(38, 'GND')] },
                { key: 'power', cells: [t(`${S}.power`), powerPin, powerPin] },
                ...(hasIdPin
                  ? [
                      {
                        key: 'id',
                        cells: [
                          t(`${S}.idPin`),
                          '-',
                          t(address === 0x76 ? `${S}.idToGnd` : `${S}.idOpen`, { secId }),
                        ],
                      },
                    ]
                  : []),
              ]}
            />
            {power === 'vbus' && (
              <Alert color="red" variant="light" icon={<IconAlertTriangle size={16} />}>
                {t(`${S}.vbusWarning`)}
              </Alert>
            )}
          </Stack>
        </List.Item>
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            kind="peripheral"
            showFound={false}
            label={t(`${S}.addBtn`)}
            activeLabel={t(`${S}.addedBadge`, { address: addressHex(address) })}
            active={!!peripheral}
            onEnable={ensurePeripheralDevice}
          />
        </List.Item>
      </LiveSteps>
      <MoreDetail>
        <Text size="sm">{t(`${S}.detailPins`)}</Text>
        <Text size="sm">{t(power === 'vbus' ? `${S}.detailVbus` : `${S}.detailVsys`)}</Text>
        {/* Two secondary Picos is a peripheral guide setup: its text wires VSYS, the hub guide VBUS */}
        {power === 'vsys' && (
          <Text size="sm">
            {t(`${S}.${hasIdPin ? 'secondBody' : 'secondBodyNoId'}`, { secId })}
          </Text>
        )}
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

// Whether the main Pico can reach the secondary, including while it updates its firmware
export function PeripheralStatus() {
  const { t } = useTranslation();
  const C = `${P}.periph-test`;
  const connected = useConfigStore((state) => state.connected);
  const peripheral = usePeripheral();

  if (!peripheral) {
    return (
      <Badge size="lg" color="gray" variant="light" leftSection={<IconCpu size={16} />} tt="none">
        {t(`${C}.notAddedBadge`)}
      </Badge>
    );
  }
  if (peripheral.updating || peripheral.rebooting) {
    return (
      <Stack gap="xs">
        <Badge
          size="lg"
          color="blue"
          variant="light"
          leftSection={<IconRefresh size={16} />}
          tt="none"
        >
          {t(peripheral.rebooting ? `${C}.rebootingBadge` : `${C}.updatingBadge`, {
            percent: peripheral.updateProgress ?? 0,
          })}
        </Badge>
        <Progress value={peripheral.rebooting ? 100 : (peripheral.updateProgress ?? 0)} animated />
      </Stack>
    );
  }
  if (connected && peripheral.connected && peripheral.wrongChip) {
    return (
      <Badge
        size="lg"
        color="red"
        variant="light"
        leftSection={<IconAlertTriangle size={16} />}
        tt="none"
      >
        {t(`${C}.wrongChipBadge`)}
      </Badge>
    );
  }
  if (connected && peripheral.connected) {
    return (
      <Badge
        size="lg"
        color="teal"
        variant="light"
        leftSection={<IconPlugConnected size={16} />}
        tt="none"
      >
        {t(`${C}.connectedBadge`, { address: addressHex(peripheral.device.peripheral?.address) })}
      </Badge>
    );
  }
  return (
    <Badge
      size="lg"
      color="yellow"
      variant="light"
      leftSection={<IconPlugConnectedX size={16} />}
      tt="none"
    >
      {t(`${C}.waitingBadge`)}
    </Badge>
  );
}

// Step 4: save, check the main Pico finds it, and where to set it up from here
export function PeripheralTestStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.periph-test`;
  const peripheral = usePeripheral();

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepSave`)}
          <Box my={6}>
            <SaveAction />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepCheck`)}
          <LiveOnly>
            <PeripheralStatus />
          </LiveOnly>
        </List.Item>
      </LiveSteps>
      <Text size="sm" c="dimmed">
        {t(`${S}.statusHint`)}
      </Text>

      <Title order={4}>{t(`${S}.nextTitle`)}</Title>
      <GuideList items={t(`${S}.nextSteps`, { returnObjects: true })} />
      {peripheral && (
        <Group>
          <Button component={Link} to={`/peripherals?id=${peripheral.id}`} variant="light">
            {t(`${S}.openPeripheralBtn`)}
          </Button>
          <Button component={Link} to="/inputs" variant="light">
            {t(`${S}.openInputsBtn`)}
          </Button>
        </Group>
      )}

      <Title order={4}>{t(`${S}.troubleTitle`)}</Title>
      <GuideList iconColor="orange" items={t(`${S}.trouble`, { returnObjects: true })} />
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
