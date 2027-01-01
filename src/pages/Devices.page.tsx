import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconBluetooth,
  IconCpu,
  IconPlus,
  IconPower,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import {
  Accordion,
  ActionIcon,
  Affix,
  Badge,
  Box,
  Button,
  Card,
  Center,
  Combobox,
  Divider,
  Flex,
  Group,
  Image,
  Input,
  InputBase,
  Loader,
  Menu,
  Modal,
  MultiSelect,
  NumberInput,
  SegmentedControl,
  Select,
  SimpleGrid,
  Space,
  Stack,
  Switch,
  Table,
  TagsInput,
  Text,
  TextInput,
  Title,
  Tooltip,
  useCombobox,
} from '@mantine/core';
import { useDisclosure, useMounted } from '@mantine/hooks';
import { getCycleSlotLabel } from '@/components/Devices/pinUtils';
import { InputBehaviorHelpLink } from '@/components/InputBehaviorHelpLink';
import { RequireDevice } from '@/components/RequireDevice/RequireDevice';
import {
  DeviceStatus,
  normalizeSubType,
  proto,
  usbDeviceKey,
  useConfigStore,
} from '../components/SettingsContext/SettingsContext';

import '@/i18n/config';

import { t } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { AddDevicePicker } from '@/components/Devices/AddDevicePicker';
import { BusType, deviceBusConflicts, i2cBusClock } from '@/components/Devices/busConflicts';
import {
  DEFAULT_TURNTABLE_POLL_INTERVAL_MS,
  DEFAULT_WII_POLL_INTERVAL_MS,
} from '@/components/Devices/deviceDefaults';
import { deviceAnchorId, useIsLinkedDevice } from '@/components/Devices/deviceLink';
import {
  canAddDeviceKind,
  DeviceKind,
  deviceKinds,
  hasPinConfiguration,
  isInputDeviceKind,
} from '@/components/Devices/deviceRegistry';
import {
  countPadMappings,
  DRUM_PAD_TYPES,
  MAX_DRUM_PADS,
  newDrumPad,
  nextPadId,
  templatePads,
} from '@/components/Devices/drumKit';
import {
  matrixPins,
  switchNetworkPins,
  withMatrixPins,
  withSwitchNetworkPins,
} from '@/components/Devices/matrixPins';
import { analogPinInput, digitalPinInput } from '@/components/Devices/pinInput';
import { DeviceContext, PinBox } from '@/components/Devices/Pins';
import { displayPanel, displayPanels } from '@/components/Inputs/displayRender';
import { RegisteredInputEditor } from '@/components/Inputs/InputEditorRegistry';
import { groupPwmShares } from '@/components/Inputs/ledOverlap';
import {
  IdSelectionContext,
  selectableCardStyle,
  selectedCardStyle,
  SelectionBar,
  SelectToggle,
  toggleOnBackgroundClick,
} from '@/components/Selection/Selection';
import {
  AllPinsNamed,
  analogPinsFor,
  AnalogPinsNamed,
  DEFAULT_GPIO_COUNT,
  I2CGroups,
  isAnalogPin,
  LedPinsNamed,
  MisoPins,
  MosiPins,
  PinOption,
  RxPins,
  SckPins,
  SclPins,
  SdaPins,
  SPIGroups,
  TxPins,
  UARTGroups,
  WirelessChipPins,
  wirelessChipPins,
} from '@/devices/pico/pins';
import { labelPin, pinName, setPinName } from '@/guides/wiredInputs';
import classes from './Devices.page.module.css';

// Other devices that could be loaded with this one, using the same hardware block on other pins
function useBusConflicts(type: BusType) {
  const id = useContext(DeviceContext);
  const deviceStatus = useConfigStore((state) => state.deviceStatus);
  return useMemo(
    () => (id ? deviceBusConflicts(deviceStatus, id, type) : []),
    [deviceStatus, id, type]
  );
}

function BusConflictNotice({
  type,
  block,
  conflicts,
}: {
  type: BusType;
  block: number;
  conflicts: ReturnType<typeof deviceBusConflicts>;
}) {
  const { t } = useTranslation();
  if (conflicts.length === 0) {
    return null;
  }
  return (
    <Text size="xs" c="red" mt={4} mb="xs">
      {t('bus.conflict_detail', {
        bus: `${type.toUpperCase()}${block}`,
        devices: [...new Set(conflicts.map((conflict) => conflict.title))].join(', '),
      })}
    </Text>
  );
}

// The bus runs at the slowest clock of the devices on it, which may be slower than this one asks for
function I2CClockNotice() {
  const { t } = useTranslation();
  const id = useContext(DeviceContext);
  const deviceStatus = useConfigStore((state) => state.deviceStatus);
  const clock = useMemo(() => (id ? i2cBusClock(deviceStatus, id) : null), [deviceStatus, id]);
  if (!clock || clock.slower.length === 0) {
    return null;
  }
  return (
    <Text size="xs" c="dimmed" mt={4} mb="xs">
      {t('bus.i2c_shared_clock', {
        clock: clock.clock / 1000,
        devices: [...new Set(clock.slower)].join(', '),
      })}
    </Text>
  );
}

function I2CDevice({
  device,
  dispatch,
}: {
  device: proto.II2CDevice;
  dispatch: (device: proto.II2CDevice) => void;
}) {
  const conflicts = useBusConflicts('i2c');
  const error =
    (I2CGroups[device.sda] !== I2CGroups[device.scl] && 'i2c.incorrect_group') ||
    (conflicts.length > 0 && 'bus.conflict') ||
    '';
  return (
    <>
      <PinBox
        label="i2c.sda.label"
        error={error}
        pin={device.sda}
        valid={SdaPins}
        dispatch={(pin) => dispatch({ ...device, sda: pin, block: parseInt(I2CGroups[pin], 10) })}
      />
      <PinBox
        label="i2c.scl.label"
        error={error}
        pin={device.scl}
        valid={SclPins}
        dispatch={(pin) => dispatch({ ...device, scl: pin, block: parseInt(I2CGroups[pin], 10) })}
      />
      <BusConflictNotice type="i2c" block={device.block} conflicts={conflicts} />
      <I2CClockNotice />
    </>
  );
}

function SPIDevice({
  device,
  dispatch,
  mosiLabel = 'spi.mosi.label',
  misoLabel = 'spi.miso.label',
  sckLabel = 'spi.sck.label',
  noMosi = false,
  noMiso = false,
  noSck = false,
}: {
  device: proto.ISPIDevice;
  dispatch: (device: proto.ISPIDevice) => void;
  mosiLabel?: string;
  misoLabel?: string;
  sckLabel?: string;
  noMosi?: boolean;
  noMiso?: boolean;
  noSck?: boolean;
}) {
  const conflicts = useBusConflicts('spi');
  const error =
    (new Set(
      [
        noMosi ? null : SPIGroups[device.mosi],
        noMiso ? null : SPIGroups[device.miso],
        noSck ? null : SPIGroups[device.sck],
      ].filter((x) => x)
    ).size !== 1 &&
      'spi.incorrect_group') ||
    (conflicts.length > 0 && 'bus.conflict') ||
    '';

  return (
    <>
      {!noMosi && (
        <PinBox
          label={mosiLabel}
          error={error}
          pin={device.mosi}
          valid={MosiPins}
          dispatch={(pin) =>
            dispatch({ ...device, block: parseInt(SPIGroups[pin], 10), mosi: pin })
          }
        />
      )}
      {!noMiso && (
        <PinBox
          label={misoLabel}
          error={error}
          pin={device.miso}
          valid={MisoPins}
          dispatch={(pin) =>
            dispatch({ ...device, block: parseInt(SPIGroups[pin], 10), miso: pin })
          }
        />
      )}
      {!noSck && (
        <PinBox
          label={sckLabel}
          error={error}
          pin={device.sck}
          valid={SckPins}
          dispatch={(pin) => dispatch({ ...device, block: parseInt(SPIGroups[pin], 10), sck: pin })}
        />
      )}
      <BusConflictNotice type="spi" block={device.block} conflicts={conflicts} />
    </>
  );
}

function UARTDevice({
  device,
  dispatch,
}: {
  device: proto.IUARTDevice;
  dispatch: (device: proto.IUARTDevice) => void;
}) {
  const conflicts = useBusConflicts('uart');
  const error =
    (UARTGroups[device.tx] !== UARTGroups[device.rx] && 'uart.incorrect_group') ||
    (conflicts.length > 0 && 'bus.conflict') ||
    '';

  return (
    <>
      <PinBox
        label="uart.tx.label"
        error={error}
        pin={device.tx}
        valid={TxPins}
        dispatch={(pin) => dispatch({ ...device, tx: pin, block: parseInt(UARTGroups[pin], 10) })}
      />
      <PinBox
        label="uart.rx.label"
        error={error}
        pin={device.rx}
        valid={RxPins}
        dispatch={(pin) => dispatch({ ...device, rx: pin, block: parseInt(UARTGroups[pin], 10) })}
      />
      <BusConflictNotice type="uart" block={device.block} conflicts={conflicts} />
    </>
  );
}

const GATE_PIN_MODES = [proto.PinMode.PullUp, proto.PinMode.PullDown, proto.PinMode.Floating];

// Only loads the device while a pin reads a certain way, so devices on different connectors can share pins
// Keeps every mapping on the same input of the device calibrated the same way, across profiles
function DeviceSyncCalibrationSection({ id }: { id: string }) {
  const { t } = useTranslation();
  const device = useConfigStore((state) => state.deviceStatus[id]?.device);
  const type = useConfigStore((state) => state.deviceStatus[id]?.type);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  if (!device || !type || !isInputDeviceKind(type)) {
    return null;
  }
  return (
    <Switch
      mt="md"
      label={t('device_sync_calibration.label')}
      description={t('device_sync_calibration.description')}
      checked={!!device.syncCalibration}
      onChange={(e) => updateDevice({ ...device, syncCalibration: e.currentTarget.checked }, id)}
    />
  );
}
function DeviceGateSection({ id }: { id: string }) {
  const { t } = useTranslation();
  const device = useConfigStore((state) => state.deviceStatus[id]?.device);
  const parentId = useConfigStore((state) => state.deviceStatus[id]?.parentId);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  // A secondary pico loads its own devices, and doesn't watch for gates changing
  if (!device || parentId !== undefined || !hasPinConfiguration(device)) {
    return null;
  }
  const gate = device.gate;
  const update = (changes: Partial<proto.IDeviceGate> | null) =>
    updateDevice(
      { ...device, gate: changes ? ({ ...gate, ...changes } as proto.IDeviceGate) : null },
      id
    );
  return (
    <Stack gap="xs" mt="md">
      <Switch
        label={t('device_gate.enable')}
        description={t('device_gate.description')}
        checked={!!gate}
        onChange={(e) =>
          update(
            e.currentTarget.checked
              ? { pin: -1, pinMode: proto.PinMode.PullUp, analog: false, minMv: 0, maxMv: 3300 }
              : null
          )
        }
      />
      {gate && (
        <>
          <SegmentedControl
            data={[
              { value: 'digital', label: t('device_gate.digital') },
              { value: 'analog', label: t('device_gate.analog') },
            ]}
            value={gate.analog ? 'analog' : 'digital'}
            onChange={(value) =>
              update(
                value === 'analog'
                  ? {
                      analog: true,
                      pinMode: proto.PinMode.Floating,
                      pin: isAnalogPin(gate.pin, useConfigStore.getState().gpioCount)
                        ? gate.pin
                        : -1,
                    }
                  : { analog: false, pinMode: proto.PinMode.PullUp }
              )
            }
          />
          <PinBox
            label="device_gate.pin"
            pin={gate.pin}
            valid={gate.analog ? AnalogPinsNamed : AllPinsNamed}
            dispatch={(pin) => update({ pin })}
          />
          <Select
            label={t('gpio.mode.label')}
            data={GATE_PIN_MODES.map((pinMode) => ({
              value: `${pinMode}`,
              label: t(`gpio.mode.${proto.PinMode[pinMode]}`),
            }))}
            value={`${gate.pinMode}`}
            allowDeselect={false}
            onChange={(value) => value !== null && update({ pinMode: Number(value) })}
          />
          {gate.analog ? (
            <Group grow>
              <NumberInput
                label={t('device_gate.min')}
                suffix=" mV"
                min={0}
                max={3300}
                value={gate.minMv ?? 0}
                onChange={(val) => update({ minMv: Number(val) || 0 })}
              />
              <NumberInput
                label={t('device_gate.max')}
                suffix=" mV"
                min={0}
                max={3300}
                value={gate.maxMv ?? 0}
                onChange={(val) => update({ maxMv: Number(val) || 0 })}
              />
            </Group>
          ) : (
            <Text size="xs" c="dimmed">
              {t(
                gate.pinMode === proto.PinMode.PullUp
                  ? 'device_gate.active_low'
                  : 'device_gate.active_high'
              )}
            </Text>
          )}
        </>
      )}
    </Stack>
  );
}

function DeviceCard({
  connected,
  id,
  type,
  type_prefix,
  title,
  image,
  children,
  deleteDevice,
  connectedLabel,
  disconnectedLabel,
  extraBadge,
  displayTitle,
}: {
  connected?: boolean;
  id?: string;
  type?: string;
  type_prefix?: string;
  title: string;
  // Shown in place of title, as it is (eg a label the user gave it)
  displayTitle?: string;
  image: string;
  children: React.ReactNode;
  deleteDevice: () => void;
  // Overrides the status badge text, for cards where "connected" is ambiguous
  connectedLabel?: string;
  disconnectedLabel?: string;
  // Shown next to the status badge
  extraBadge?: React.ReactNode;
}) {
  const [opened, { open, close }] = useDisclosure(false);
  const { t } = useTranslation();
  // Only the devices page lets cards be selected
  const deviceId = useContext(DeviceContext);
  const selection = useContext(IdSelectionContext);
  const selectable = !!deviceId && !!selection;
  const selected = selectable && selection.isSelected(deviceId);
  const onSelect = (on: boolean) => deviceId && selection?.select(deviceId, on);
  // Opened from a link to this card (eg from a mapping that uses the device), so bring it into
  // view and outline it for a moment
  const linked = useIsLinkedDevice(deviceId);
  const cardRef = useRef<HTMLDivElement>(null);
  const [highlighted, setHighlighted] = useState(linked);
  useEffect(() => {
    if (!linked) {
      return;
    }
    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const timer = setTimeout(() => setHighlighted(false), 2500);
    return () => clearTimeout(timer);
  }, [linked]);
  // Not every device has artwork yet, so those get a placeholder instead of a broken image
  const [failedImage, setFailedImage] = useState<string>();
  // Absolute, so the cover also resolves when the card is shown on a nested route like the guides
  const imageSrc = /^(\/|https?:|data:)/.test(image) ? image : `/${image}`;
  const badge = useMemo(
    () =>
      connected ? (
        <Badge size="md" color="blue">
          {connectedLabel
            ? t(connectedLabel)
            : type
              ? t('connected_with_type', { type: t(`${type_prefix}.${type}`) })
              : t('connected')}
        </Badge>
      ) : (
        <Badge size="md" color="red">
          {t(disconnectedLabel ?? 'disconnected')}
        </Badge>
      ),
    [connected, type, connectedLabel, disconnectedLabel]
  );
  return (
    <>
      <Modal opened={opened} onClose={close} title={t('delete_device_dialog.title')} centered>
        {t('delete_device_dialog.desc')}
        <Space h="md" />
        <Flex justify="flex-end">
          <Group align="flex-end">
            <Button
              onClick={() => {
                deleteDevice();
                close();
              }}
              color="red"
            >
              {t('delete_device_dialog.confirm')}
            </Button>
            <Button onClick={close}>{t('common.cancel')}</Button>
          </Group>
        </Flex>
      </Modal>
      <Card
        ref={cardRef}
        className={classes.deviceCard}
        id={deviceId ? deviceAnchorId(deviceId) : undefined}
        shadow="sm"
        padding="lg"
        radius="md"
        withBorder
        style={{
          ...(selectable ? selectableCardStyle : undefined),
          ...(selected ? selectedCardStyle : undefined),
          ...(linked && {
            outline: `2px solid ${highlighted ? 'var(--mantine-primary-color-filled)' : 'transparent'}`,
            transition: 'outline-color 1s',
          }),
        }}
        onClick={selectable ? (e) => toggleOnBackgroundClick(e, selected, onSelect) : undefined}
      >
        <Flex justify="flex-end" gap={4}>
          {selectable && <SelectToggle selected={selected} onSelect={onSelect} />}
          <ActionIcon
            color="red"
            title={t('common.delete')}
            aria-label={t('common.delete')}
            onClick={open}
          >
            <IconTrash style={{ width: '70%', height: '70%' }} />
          </ActionIcon>
        </Flex>
        <Card.Section>
          <Center>
            {failedImage === image ? (
              <Center h={160}>
                <IconCpu size={96} stroke={1} color="var(--mantine-color-dimmed)" />
              </Center>
            ) : image.endsWith('.svg') ? (
              // SVG covers are monochrome glyphs, used as a mask so they follow the colour scheme
              <Box
                h={160}
                w="100%"
                role="img"
                aria-label={t(title)}
                style={{
                  backgroundColor: 'var(--mantine-color-text)',
                  mask: `url(${imageSrc}) center / contain no-repeat`,
                  WebkitMask: `url(${imageSrc}) center / contain no-repeat`,
                }}
              />
            ) : (
              <Image
                src={imageSrc}
                height={160}
                fit="scale-down"
                alt={title}
                onError={() => setFailedImage(image)}
              />
            )}
          </Center>
        </Card.Section>
        <Flex mt="md" mb="xs" justify="center" align="center" gap="xs">
          <Title order={2} fw={700}>
            {displayTitle || (id ? t(title, { id }) : t(title))}
          </Title>{' '}
        </Flex>
        <Center>
          <Group gap="xs">
            {connected === null || connected === undefined ? null : badge}
            {extraBadge}
          </Group>
        </Center>
        {children}
        {deviceId && <DeviceSyncCalibrationSection id={deviceId} />}
        {deviceId && <DeviceGateSection id={deviceId} />}
      </Card>
    </>
  );
}

function LabeledSegmentedControl({
  data,
  label,
  description,
  value,
  translateData = true,
  dispatch,
}: {
  data: { label: string; value: string }[];
  label: string;
  description: string;
  value: string;
  translateData?: boolean;
  dispatch: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Input.Wrapper label={t(label)} description={t(description)}>
      <SegmentedControl
        fullWidth
        data={translateData ? data.map(({ label, value }) => ({ label: t(label), value })) : data}
        value={value}
        onChange={(value) => dispatch(value)}
      />
    </Input.Wrapper>
  );
}

export function LabeledDropdown({
  data,
  label,
  description,
  value,
  dispatch,
}: {
  data: { label: string; value: string }[];
  label: string;
  description?: string;
  value: string;
  dispatch: (value: string) => void;
}) {
  const { t } = useTranslation();
  const combobox = useCombobox({
    onDropdownOpen: () => combobox.updateSelectedOptionIndex('selected', { scrollIntoView: true }),
  });

  if (!dispatch) {
    return (
      <InputBase
        disabled
        label={t(label)}
        description={description && t(description)}
        component="button"
        type="button"
        rightSection={<Combobox.Chevron />}
        rightSectionPointerEvents="none"
      >
        {t(value)}
      </InputBase>
    );
  }

  const mainElement = (
    <InputBase
      label={t(label)}
      description={description && t(description)}
      component="button"
      type="button"
      pointer
      rightSection={<Combobox.Chevron />}
      rightSectionPointerEvents="none"
      onClick={() => combobox.toggleDropdown()}
    >
      {t(value.toLowerCase())}
    </InputBase>
  );

  return (
    <Combobox
      store={combobox}
      onOptionSubmit={(val) => {
        dispatch(val);
        combobox.closeDropdown();
      }}
    >
      <Combobox.Target>{mainElement}</Combobox.Target>

      <Combobox.Dropdown>
        <Combobox.Options mah={200} style={{ overflowY: 'auto' }}>
          {combobox.dropdownOpened &&
            Object.entries(data).map((item) => (
              <Combobox.Option
                value={item[0]}
                key={item[0]}
                selected={item[1].label.toLowerCase() === value.toLowerCase()}
              >
                {t(item[1].label, item[1])}
              </Combobox.Option>
            ))}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}

function WiiExtensionDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.wii) {
    throw new Error('device null!');
  }
  const wii = device.wii;
  return (
    <DeviceCard
      connected={
        status.wiiExtType !== proto.WiiExtType.WiiNoExtension &&
        status.wiiExtType !== proto.WiiExtType.WiiNotInitialised
      }
      type_prefix="wiiExt"
      title="devices.wii"
      type={proto.WiiExtType[status.wiiExtType]}
      image="covers/devices/wii.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice
        device={wii.i2c}
        dispatch={(val) =>
          updateDevice({ deviceid: parseInt(id, 10), wii: { ...wii, i2c: val } }, id)
        }
      />
      <NumberInput
        label={t('wii.pollInterval.label')}
        description={t('wii.pollInterval.description')}
        min={1}
        step={1}
        allowDecimal={false}
        value={wii.turntablePollIntervalMs ?? DEFAULT_WII_POLL_INTERVAL_MS}
        onChange={(value) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              wii: {
                ...wii,
                turntablePollIntervalMs:
                  typeof value === 'number' && value >= 1 ? value : DEFAULT_WII_POLL_INTERVAL_MS,
              },
            },
            id
          )
        }
      />
    </DeviceCard>
  );
}

function BandHeroDrumDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.bhDrum) {
    throw new Error('device null!');
  }
  const bhDrum = device.bhDrum;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.bhDrum"
      image="covers/devices/bhDrum.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice
        device={bhDrum.i2c}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), bhDrum: { ...bhDrum, i2c: { ...val, clock: 100000 } } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
function WorldTourDrumDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.worldTourDrum) {
    throw new Error('device null!');
  }
  const worldTourDrum = device.worldTourDrum;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.worldTourDrum"
      image="covers/devices/worldTourDrum.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <SPIDevice
        device={worldTourDrum.spi}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), worldTourDrum: { ...worldTourDrum, spi: val } },
            id
          )
        }
      />

      <PinBox
        label="worldTourDrum.csPin"
        pin={worldTourDrum.csPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), worldTourDrum: { ...worldTourDrum, csPin: pin } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
function AccelerometerDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.accelerometer) {
    throw new Error('device null!');
  }
  const accelerometer = device.accelerometer;
  const update = (changes: Partial<proto.IAccelerometerDevice>) =>
    updateDevice(
      { deviceid: parseInt(id, 10), accelerometer: { ...accelerometer, ...changes } },
      id
    );
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.accelerometer"
      image="covers/devices/accelerometer.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice device={accelerometer.i2c} dispatch={(val) => update({ i2c: val })} />
      <AccelerometerFilters accelerometer={accelerometer} update={update} />
    </DeviceCard>
  );
}
// Filters the firmware runs on every accelerometer sample, before any mapping sees it
function AccelerometerFilters({
  accelerometer,
  update,
}: {
  accelerometer: proto.IAccelerometerDevice;
  update: (changes: Partial<proto.IAccelerometerDevice>) => void;
}) {
  const { t } = useTranslation();
  // Mappings link here to show these filters, so open them rather than leaving them collapsed
  const linked = useIsLinkedDevice(useContext(DeviceContext));
  return (
    <Accordion defaultValue={linked ? 'filters' : null}>
      <Accordion.Item value="filters">
        <Accordion.Control>{t('accelerometer.filters.title')}</Accordion.Control>
        <Accordion.Panel>
          <Text size="sm" c="dimmed">
            {t('accelerometer.filters.description')}
          </Text>
          <Space h="md" />
          <Switch
            label={t('accelerometer.filters.gate.label')}
            description={t('accelerometer.filters.gate.description')}
            checked={accelerometer.gateTolerance != null}
            onChange={(event) =>
              update({ gateTolerance: event.currentTarget.checked ? 0.3 : null })
            }
          />
          {accelerometer.gateTolerance != null && (
            <NumberInput
              mt="xs"
              label={t('accelerometer.filters.gate.tolerance')}
              decimalScale={2}
              min={0.05}
              step={0.05}
              value={accelerometer.gateTolerance}
              onChange={(val) => update({ gateTolerance: Number(val) || 0.05 })}
            />
          )}
          <Space h="md" />
          <Switch
            label={t('accelerometer.filters.median.label')}
            description={t('accelerometer.filters.median.description')}
            checked={accelerometer.medianSamples != null}
            onChange={(event) => update({ medianSamples: event.currentTarget.checked ? 5 : null })}
          />
          {accelerometer.medianSamples != null && (
            <NumberInput
              mt="xs"
              label={t('accelerometer.filters.median.samples')}
              min={3}
              max={9}
              step={1}
              allowDecimal={false}
              value={accelerometer.medianSamples}
              onChange={(val) =>
                update({
                  medianSamples: Math.min(9, Math.max(3, parseInt(val.toString(), 10) || 3)),
                })
              }
            />
          )}
          <Space h="md" />
          <Switch
            label={t('accelerometer.filters.lowPass.label')}
            description={t('accelerometer.filters.lowPass.description')}
            checked={accelerometer.lowPassCutoff != null}
            onChange={(event) => update({ lowPassCutoff: event.currentTarget.checked ? 8 : null })}
          />
          {accelerometer.lowPassCutoff != null && (
            <NumberInput
              mt="xs"
              label={t('filter.cutoff')}
              decimalScale={2}
              min={0.1}
              step={1}
              value={accelerometer.lowPassCutoff}
              onChange={(val) => update({ lowPassCutoff: Number(val) || 0.1 })}
            />
          )}
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
function MPR121Device({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  const { t } = useTranslation();
  if (!device.mpr121) {
    throw new Error('device null!');
  }
  const mpr121 = device.mpr121;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.mpr121"
      image="covers/devices/mpr121.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice
        device={mpr121.i2c}
        dispatch={(val) =>
          updateDevice({ deviceid: parseInt(id, 10), mpr121: { ...mpr121, i2c: val } }, id)
        }
      />
      <NumberInput
        label={t('mpr121.touchpad_count')}
        value={mpr121.touchpadCount}
        onChange={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), mpr121: { ...mpr121, touchpadCount: Number(val) } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
function DisplayDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  const { t } = useTranslation();
  if (!device.display) {
    throw new Error('device null!');
  }
  const display = device.display;
  const update = (changes: Partial<proto.IDisplayDevice>) =>
    updateDevice({ deviceid: parseInt(id, 10), display: { ...display, ...changes } }, id);
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.display"
      image="covers/devices/display.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <LabeledSegmentedControl
        label="display.bus"
        description="display.bus_description"
        data={[
          { label: 'display.buses.i2c', value: 'i2c' },
          { label: 'display.buses.spi', value: 'spi' },
        ]}
        value={display.spi ? 'spi' : 'i2c'}
        dispatch={(bus) => {
          if ((bus === 'spi') === !!display.spi) {
            return;
          }
          // The firmware picks the SPI clock from the controller
          update(
            bus === 'spi'
              ? {
                  i2c: null,
                  address: null,
                  spi: { mosi: -1, miso: -1, sck: -1, block: 0, clock: 8000000 },
                  dcPin: -1,
                }
              : {
                  i2c: { sda: -1, scl: -1, block: 0, clock: 400000 },
                  spi: null,
                  dcPin: null,
                  csPin: null,
                  resetPin: null,
                }
          );
        }}
      />
      {display.spi ? (
        <>
          <SPIDevice
            device={display.spi}
            mosiLabel="display.mosi"
            sckLabel="display.sck"
            noMiso
            dispatch={(spi) => update({ spi })}
          />
          <PinBox
            label="display.dc"
            pin={display.dcPin ?? -1}
            valid={AllPinsNamed}
            dispatch={(dcPin) => update({ dcPin })}
          />
          <PinBox
            label="display.cs"
            pin={display.csPin ?? -1}
            valid={AllPinsNamed}
            optional
            dispatch={(csPin) => update({ csPin })}
          />
          <PinBox
            label="display.reset"
            pin={display.resetPin ?? -1}
            valid={AllPinsNamed}
            optional
            dispatch={(resetPin) => update({ resetPin })}
          />
          <Text size="xs" c="dimmed" mt={4} mb="xs">
            {t('display.spi_pins_description')}
          </Text>
        </>
      ) : (
        <I2CDevice
          device={display.i2c ?? { sda: -1, scl: -1, block: 0, clock: 400000 }}
          dispatch={(i2c) => update({ i2c })}
        />
      )}
      <Select
        label={t('display.controller')}
        description={t('display.controller_description')}
        allowDeselect={false}
        data={[
          { value: `${proto.DisplayController.DisplaySSD1306}`, label: 'SSD1306' },
          { value: `${proto.DisplayController.DisplaySSD1309}`, label: 'SSD1309' },
          { value: `${proto.DisplayController.DisplaySH1106}`, label: 'SH1106' },
          { value: `${proto.DisplayController.DisplaySH1107}`, label: 'SH1107' },
        ]}
        value={`${display.controller}`}
        onChange={(val) => {
          if (val == null) {
            return;
          }
          const controller = parseInt(val, 10) as proto.DisplayController;
          // The SH1107's panels are a different shape, so it starts on its most common one
          const panel = displayPanels(controller)[0];
          update(
            controller === proto.DisplayController.DisplaySH1107
              ? { controller, width: panel.width, height: null }
              : { controller, width: null, height: displayPanel(display).height === 32 ? 32 : 64 }
          );
        }}
      />
      {!display.spi && (
        <Select
          mt="xs"
          label={t('display.address')}
          description={t('display.address_description')}
          allowDeselect={false}
          data={['0x3C', '0x3D']}
          value={`0x${(display.address ?? 0x3c).toString(16).toUpperCase()}`}
          onChange={(val) => val != null && update({ address: parseInt(val, 16) })}
        />
      )}
      <Select
        mt="xs"
        label={t('display.size')}
        allowDeselect={false}
        data={displayPanels(display.controller).map(({ width, height }) => ({
          value: `${width}x${height}`,
          label: `${width} x ${height}`,
        }))}
        value={`${displayPanel(display).width}x${displayPanel(display).height}`}
        onChange={(val) => {
          if (val == null) {
            return;
          }
          const [width, height] = val.split('x').map((x) => parseInt(x, 10));
          update(
            display.controller === proto.DisplayController.DisplaySH1107 ? { width } : { height }
          );
        }}
      />
      <Select
        mt="xs"
        label={t('display.rotation')}
        description={t('display.rotation_description')}
        allowDeselect={false}
        data={[0, 1, 2, 3].map((turns) => ({
          value: `${turns}`,
          label: t('display.degrees', { degrees: turns * 90 }),
        }))}
        value={`${display.rotation ?? 0}`}
        onChange={(val) => val != null && update({ rotation: parseInt(val, 10) })}
      />
      <NumberInput
        mt="xs"
        label={t('display.contrast')}
        min={0}
        max={255}
        value={display.contrast ?? 207}
        onChange={(val) => update({ contrast: Math.max(0, Math.min(255, Number(val) || 0)) })}
      />
    </DeviceCard>
  );
}
function CrazyGuitarNeckDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.crazyGuitarNeck) {
    throw new Error('device null!');
  }
  const crazyGuitarNeck = device.crazyGuitarNeck;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.crazyGuitarNeck"
      image="covers/devices/crazyGuitarNeck.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice
        device={crazyGuitarNeck.i2c}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), crazyGuitarNeck: { ...crazyGuitarNeck, i2c: val } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
function GH5NeckDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.gh5Neck) {
    throw new Error('device null!');
  }
  const gh5Neck = device.gh5Neck;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.gh5Neck"
      image="covers/devices/gh5Neck.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice
        device={gh5Neck.i2c}
        dispatch={(val) =>
          updateDevice({ deviceid: parseInt(id, 10), gh5Neck: { ...gh5Neck, i2c: val } }, id)
        }
      />
    </DeviceCard>
  );
}
function DJHeroTurntableDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.djhTurntable) {
    throw new Error('device null!');
  }
  const djhTurntable = device.djhTurntable;
  const update = (changes: Partial<proto.IDJHeroTurntableDevice>) =>
    updateDevice({ deviceid: parseInt(id, 10), djhTurntable: { ...djhTurntable, ...changes } }, id);
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.djhTurntable"
      image="covers/devices/djhTurntable.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice device={djhTurntable.i2c} dispatch={(val) => update({ i2c: val })} />
      <SegmentedControl
        data={[
          { label: t('djhTurntable.left'), value: 'left' },
          { label: t('djhTurntable.right'), value: 'right' },
        ]}
        value={djhTurntable.left ? 'left' : 'right'}
        onChange={(val) => update({ left: val === 'left' })}
      />
      <NumberInput
        label={t('djhTurntable.pollInterval.label')}
        description={t('djhTurntable.pollInterval.description')}
        min={1}
        step={1}
        allowDecimal={false}
        value={djhTurntable.pollIntervalMs ?? DEFAULT_TURNTABLE_POLL_INTERVAL_MS}
        onChange={(value) =>
          update({
            pollIntervalMs:
              typeof value === 'number' && value >= 1 ? value : DEFAULT_TURNTABLE_POLL_INTERVAL_MS,
          })
        }
      />
    </DeviceCard>
  );
}
// The secondary Pico picks 0x75 or 0x76 from its ID pin
const peripheralData = [
  { label: '0x75', value: '0x75' },
  { label: '0x76', value: '0x76' },
];
function PeripheralDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.peripheral) {
    throw new Error('device null!');
  }
  const peripheral = device.peripheral;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.peripheral"
      image="covers/devices/peripheral.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice
        device={peripheral.i2c}
        dispatch={(val) =>
          updateDevice({ deviceid: parseInt(id, 10), peripheral: { ...peripheral, i2c: val } }, id)
        }
      />
      <LabeledSegmentedControl
        data={peripheralData}
        translateData={false}
        value={`0x${peripheral.address.toString(16)}`}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), peripheral: { ...peripheral, address: Number(val) } },
            id
          )
        }
        label="peripheral.address.label"
        description="peripheral.address.description"
      />
    </DeviceCard>
  );
}
function ADS1115Device({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.ads1115) {
    throw new Error('device null!');
  }
  const ads1115 = device.ads1115;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.ads1115"
      image="covers/devices/ads1115.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice
        device={ads1115.i2c}
        dispatch={(val) =>
          updateDevice({ deviceid: parseInt(id, 10), ads1115: { ...ads1115, i2c: val } }, id)
        }
      />
      <PinBox
        label="ads1115.interrupt.pin"
        pin={ads1115.interrupt}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), ads1115: { ...ads1115, interrupt: pin } }, id)
        }
      />
      {/* <LabeledSegmentedControl
        data={peripheralData}
        translateData={false}
        value={`0x${peripheral.address.toString(16)}`}
        dispatch={(val) =>
          updateDevice({ peripheral: { ...peripheral, address: Number(val) } }, id)
        }
        label="peripheral.address.label"
        description="peripheral.address.description"
      /> */}
    </DeviceCard>
  );
}
function MidiSerialDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.midiSerial) {
    throw new Error('device null!');
  }
  const midiSerial = device.midiSerial;
  const uart = midiSerial.uart;
  const output = midiSerial.direction === proto.MidiSerialDirection.MidiSerialOut;
  const dispatch = (val: proto.ISerialMidiDevice) =>
    updateDevice(
      {
        deviceid: parseInt(id, 10),
        midiSerial: { ...val, uart: { ...val.uart, baudrate: 31250 } },
      },
      id
    );
  return (
    <DeviceCard
      title="devices.midiSerial"
      image="covers/devices/midiSerial.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <LabeledSegmentedControl
        data={[
          { label: 'midi_serial.direction.in', value: `${proto.MidiSerialDirection.MidiSerialIn}` },
          {
            label: 'midi_serial.direction.out',
            value: `${proto.MidiSerialDirection.MidiSerialOut}`,
          },
        ]}
        value={`${output ? proto.MidiSerialDirection.MidiSerialOut : proto.MidiSerialDirection.MidiSerialIn}`}
        dispatch={(val) =>
          // The jack only uses one pin, so the other one is cleared rather than left reserved
          dispatch({
            ...midiSerial,
            direction: parseInt(val, 10),
            uart: { ...uart, tx: -1, rx: -1 },
          })
        }
        label="midi_serial.direction.label"
        description="midi_serial.direction.description"
      />
      {output ? (
        <PinBox
          label="midi_serial.out_pin"
          pin={uart.tx}
          valid={TxPins}
          dispatch={(pin) =>
            dispatch({
              ...midiSerial,
              uart: { ...uart, rx: -1, tx: pin, block: parseInt(UARTGroups[pin], 10) },
            })
          }
        />
      ) : (
        <PinBox
          label="midi_serial.in_pin"
          pin={uart.rx}
          valid={RxPins}
          dispatch={(pin) =>
            dispatch({
              ...midiSerial,
              uart: { ...uart, tx: -1, rx: pin, block: parseInt(UARTGroups[pin], 10) },
            })
          }
        />
      )}
    </DeviceCard>
  );
}
function InfiniumFaderDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.infiniumFader) {
    throw new Error('device null!');
  }
  const infiniumFader = device.infiniumFader;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.infiniumFader"
      image="covers/devices/infiniumFader.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <UARTDevice
        device={infiniumFader.uart}
        dispatch={(val) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              infiniumFader: { ...infiniumFader, uart: { ...val, baudrate: 31250 } },
            },
            id
          )
        }
      />
    </DeviceCard>
  );
}
function CrkdNeckDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.crkdNeck) {
    throw new Error('device null!');
  }
  const crkdNeck = device.crkdNeck;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.crkdNeck"
      image="covers/devices/crkdNeck.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <UARTDevice
        device={crkdNeck.uart}
        dispatch={(val) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              crkdNeck: { ...crkdNeck, uart: { ...val, baudrate: 460800 } },
            },
            id
          )
        }
      />
    </DeviceCard>
  );
}
function CrkdDrumCalibration({
  id,
  type,
  data,
}: {
  id: string;
  type: proto.CrkdDrumCalibrationType;
  data: proto.ICrkdCalibrationData;
}) {
  const { t } = useTranslation();
  const updateCrkdDrumCalibration = useConfigStore((state) => state.updateCrkdDrumCalibration);
  const keys = Object.keys(data) as Array<keyof proto.ICrkdCalibrationData>;
  return (
    <>
      {keys.map((key) => (
        <NumberInput
          label={t(`crkdDrum.calibration.${key}`)}
          value={data[key]}
          onChange={(val) => updateCrkdDrumCalibration(id, type, key, parseInt(val.toString(), 10))}
        />
      ))}
    </>
  );
}
function CrkdDrumDevice({ id }: { id: string }) {
  const { t } = useTranslation();
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.crkdDrum) {
    throw new Error('device null!');
  }
  const crkdDrum = device.crkdDrum;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.crkdDrum"
      image="covers/devices/crkdDrum.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <UARTDevice
        device={crkdDrum.uart}
        dispatch={(val) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              crkdDrum: { ...crkdDrum, uart: { ...val, baudrate: 460800 } },
            },
            id
          )
        }
      />
      <Accordion>
        <Accordion.Item value="debounce">
          <Accordion.Control>{t('crkdDrum.debounce', 'Debounce')}</Accordion.Control>
          <Accordion.Panel>
            <>
              <CrkdDrumCalibration
                id={id}
                type={proto.CrkdDrumCalibrationType.Debounce}
                data={status.crkdDrumCalibration[proto.CrkdDrumCalibrationType.Debounce]}
              />
            </>
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="min">
          <Accordion.Control>{t('crkdDrum.min', 'Min Threshold')}</Accordion.Control>
          <Accordion.Panel>
            <>
              <CrkdDrumCalibration
                id={id}
                type={proto.CrkdDrumCalibrationType.Min}
                data={status.crkdDrumCalibration[proto.CrkdDrumCalibrationType.Min]}
              />
            </>
          </Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="max">
          <Accordion.Control>{t('crkdDrum.max', 'Max Threshold')}</Accordion.Control>
          <Accordion.Panel>
            <>
              <CrkdDrumCalibration
                id={id}
                type={proto.CrkdDrumCalibrationType.Max}
                data={status.crkdDrumCalibration[proto.CrkdDrumCalibrationType.Max]}
              />
            </>
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
    </DeviceCard>
  );
}
function ProtarNeckDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.protarNeck) {
    throw new Error('device null!');
  }
  const protarNeck = device.protarNeck!;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.protarNeck"
      image="covers/devices/protarNeck.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <SPIDevice
        device={protarNeck.spi!}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), protarNeck: { ...protarNeck, spi: { ...val } } },
            id
          )
        }
      />
      <PinBox
        label="spi.cs.label"
        pin={protarNeck.attPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), protarNeck: { ...protarNeck, attPin: pin } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
function DebugDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.debug) {
    throw new Error('device null!');
  }
  const debug = device.debug;
  return (
    <DeviceCard
      title="devices.debug"
      image="covers/devices/debug.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <UARTDevice
        device={debug.uart}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), debug: { ...debug, uart: { ...val, baudrate: 115200 } } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
const ws2812TypeData = Object.keys(proto.WS2812Type).map((t) => ({
  label: `ws2812.types.${t.toLowerCase()}`,
  value: t,
}));
function WS2812Device({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.ws2812) {
    throw new Error('device null!');
  }
  const ws2812 = device.ws2812;
  return (
    <DeviceCard
      title="devices.ws2812"
      image="covers/devices/ws2812.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <PinBox
        label="ws2812.pin"
        pin={ws2812.pin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), ws2812: { ...ws2812, pin } }, id)
        }
      />
      <NumberInput
        label={t('ws2812.led_count')}
        value={ws2812.count}
        onChange={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), ws2812: { ...ws2812, count: Number(val) } },
            id
          )
        }
      />
      <LabeledDropdown
        data={ws2812TypeData}
        label="ws2812.type"
        value={`ws2812.types.${proto.WS2812Type[ws2812.type]}`}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), ws2812: { ...ws2812, type: parseInt(val, 10) + 1 } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
const apa102TypeData = Object.keys(proto.APA102Type).map((t) => ({
  label: `apa102.types.${t.toLowerCase()}`,
  value: t,
}));
function APA102Device({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.apa102) {
    throw new Error('device null!');
  }
  const apa102 = device.apa102;
  return (
    <DeviceCard
      title="devices.apa102"
      image="covers/devices/apa102.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <SPIDevice
        device={apa102.spi}
        misoLabel="none"
        mosiLabel="apa102.mosi"
        sckLabel="apa102.sck"
        noMiso
        dispatch={(val) =>
          updateDevice({ deviceid: parseInt(id, 10), apa102: { ...apa102, spi: val } }, id)
        }
      />
      <NumberInput
        label={t('apa102.led_count')}
        value={apa102.count}
        onChange={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), apa102: { ...apa102, count: Number(val) } },
            id
          )
        }
      />
      <LabeledDropdown
        data={apa102TypeData}
        label="apa102.type"
        value={`apa102.types.${proto.APA102Type[apa102.type]}`}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), apa102: { ...apa102, type: parseInt(val, 10) + 1 } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
function STP16CPCDevice({ id }: { id: string }) {
  const { t } = useTranslation();
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.stp16cpc) {
    throw new Error('device null!');
  }
  const stp16cpc = device.stp16cpc;
  return (
    <DeviceCard
      title="devices.stp16cpc"
      image="covers/devices/stp16cpc.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <SPIDevice
        device={stp16cpc.spi}
        misoLabel="none"
        mosiLabel="stp16cpc.mosi.pin"
        sckLabel="stp16cpc.clock.pin"
        noMiso
        dispatch={(val) =>
          updateDevice({ deviceid: parseInt(id, 10), stp16cpc: { ...stp16cpc, spi: val } }, id)
        }
      />
      <PinBox
        label="stp16cpc.oe.pin"
        pin={stp16cpc.oe}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), stp16cpc: { ...stp16cpc, oe: pin } }, id)
        }
      />
      <PinBox
        label="stp16cpc.le.pin"
        pin={stp16cpc.le}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), stp16cpc: { ...stp16cpc, le: pin } }, id)
        }
      />
      <NumberInput
        label={t('stp16cpc.count')}
        value={stp16cpc.count}
        onChange={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), stp16cpc: { ...stp16cpc, count: Number(val) } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
function Max1704XDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.max1704x) {
    throw new Error('device null!');
  }
  const max1704x = device.max1704x;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.max1704x"
      image="covers/devices/max1704x.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice
        device={max1704x.i2c}
        dispatch={(val) =>
          updateDevice({ deviceid: parseInt(id, 10), max1704x: { ...max1704x, i2c: val } }, id)
        }
      />
      <BatteryLevel level={status.battery} />
    </DeviceCard>
  );
}

function BatteryLevel({ level }: { level?: number }) {
  const { t } = useTranslation();
  if (level === undefined) {
    return null;
  }
  return (
    <Text size="sm" mt="md">
      {t('battery.level', { level })}
    </Text>
  );
}

function AdcBatteryDevice({ id }: { id: string }) {
  const { t } = useTranslation();
  const gpioCount = useConfigStore((state) => state.gpioCount);
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.adcBattery) {
    throw new Error('device null!');
  }
  const battery = device.adcBattery;
  const update = (changes: Partial<proto.IAdcBatteryDevice>) =>
    updateDevice({ deviceid: parseInt(id, 10), adcBattery: { ...battery, ...changes } }, id);
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.adcBattery"
      image="covers/devices/adcBattery.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <Text size="sm" c="dimmed">
        {t('battery.description')}
      </Text>
      <Select
        mt="xs"
        label={t('battery.pin')}
        description={t('battery.pin_description')}
        allowDeselect={false}
        data={analogPinsFor(gpioCount).map((pin) => ({
          value: `${pin}`,
          label: t('pin', { pin }),
        }))}
        value={`${battery.pin}`}
        onChange={(val) => val != null && update({ pin: parseInt(val, 10) })}
      />
      <NumberInput
        mt="xs"
        label={t('battery.divider')}
        description={t('battery.divider_description')}
        decimalScale={3}
        step={0.1}
        min={1}
        value={battery.dividerX1000 / 1000}
        onChange={(val) => update({ dividerX1000: Math.round((Number(val) || 1) * 1000) })}
      />
      <NumberInput
        mt="xs"
        label={t('battery.empty')}
        suffix=" mV"
        min={0}
        value={battery.emptyMv}
        onChange={(val) => update({ emptyMv: Number(val) || 0 })}
      />
      <NumberInput
        mt="xs"
        label={t('battery.full')}
        description={t('battery.full_description')}
        suffix=" mV"
        min={0}
        value={battery.fullMv}
        onChange={(val) => update({ fullMv: Number(val) || 0 })}
      />
      <BatteryLevel level={status.battery} />
    </DeviceCard>
  );
}

function XboxOneAuthDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.xboxOneAuth) {
    throw new Error('device null!');
  }
  const xboxOneAuth = device.xboxOneAuth;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.xboxOneAuth"
      image="covers/devices/xboxOneAuth.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice
        device={xboxOneAuth.i2c}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), xboxOneAuth: { ...xboxOneAuth, i2c: val } },
            id
          )
        }
      />
      <PinBox
        label="xboxOneAuth.reset.pin"
        pin={xboxOneAuth.resetPin ?? -1}
        optional
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), xboxOneAuth: { ...xboxOneAuth, resetPin: pin } },
            id
          )
        }
      />
    </DeviceCard>
  );
}

function PSXDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.psx) {
    throw new Error('device null!');
  }
  const psx = device.psx;
  return (
    <DeviceCard
      connected={status.ps2CntType !== proto.PS2ControllerType.PS2ControllerTypeUnknown}
      type={proto.PS2ControllerType[status.ps2CntType]}
      type_prefix="ps2Cnt"
      title="devices.psx"
      image="covers/devices/psx.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <SPIDevice
        device={psx.spi}
        mosiLabel="psx.command.pin"
        misoLabel="psx.data.pin"
        sckLabel="psx.clock.pin"
        dispatch={(val) =>
          updateDevice({ deviceid: parseInt(id, 10), psx: { ...psx, spi: val } }, id)
        }
      />
      <PinBox
        label="psx.attention.pin"
        pin={psx.attPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), psx: { ...psx, attPin: pin } }, id)
        }
      />
      <PinBox
        label="psx.acknowledge.pin"
        pin={psx.ackPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), psx: { ...psx, ackPin: pin } }, id)
        }
      />
    </DeviceCard>
  );
}

function VTechExpanderDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.vtechExpander) {
    throw new Error('device null!');
  }
  const vtechExpander = device.vtechExpander;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.vtechExpander"
      image="covers/devices/vtechExpander.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <SPIDevice
        device={vtechExpander.spi}
        mosiLabel="spi.mosi.label"
        misoLabel="spi.miso.label"
        sckLabel="spi.sck.label"
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), vtechExpander: { ...vtechExpander, spi: val } },
            id
          )
        }
      />
      <PinBox
        label="spi.cs.label"
        pin={vtechExpander.attPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), vtechExpander: { ...vtechExpander, attPin: pin } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
const multiplexerData = [
  { label: 'multiplexer.selector.eightChannel', value: 'false' },
  { label: 'multiplexer.selector.sixteenChannel', value: 'true' },
];
function MultiplexerDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.multiplexer) {
    throw new Error('device null!');
  }
  const multiplexer = device.multiplexer;
  return (
    <DeviceCard
      title="devices.multiplexer"
      image="covers/devices/multiplexer.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <LabeledSegmentedControl
        data={multiplexerData}
        value={multiplexer.sixteenChannel.toString()}
        dispatch={(val) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              multiplexer: { ...multiplexer, sixteenChannel: val === 'true' },
            },
            id
          )
        }
        label="multiplexer.selector.label"
        description="multiplexer.selector.description"
      />
      <Switch
        mt="md"
        label={t('multiplexer.slow.label')}
        description={t('multiplexer.slow.description')}
        checked={!!multiplexer.slow}
        onChange={(event) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              multiplexer: { ...multiplexer, slow: event.currentTarget.checked },
            },
            id
          )
        }
      />
      <PinBox
        label="multiplexer.input.label"
        pin={multiplexer.inputPin}
        valid={AnalogPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), multiplexer: { ...multiplexer, inputPin: pin } },
            id
          )
        }
      />
      <PinBox
        label="multiplexer.s0.label"
        pin={multiplexer.s0Pin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), multiplexer: { ...multiplexer, s0Pin: pin } },
            id
          )
        }
      />
      <PinBox
        label="multiplexer.s1.label"
        pin={multiplexer.s1Pin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), multiplexer: { ...multiplexer, s1Pin: pin } },
            id
          )
        }
      />
      <PinBox
        label="multiplexer.s2.label"
        pin={multiplexer.s2Pin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), multiplexer: { ...multiplexer, s2Pin: pin } },
            id
          )
        }
      />
      {multiplexer.sixteenChannel && (
        <PinBox
          label="multiplexer.s3.label"
          pin={multiplexer.s3Pin}
          valid={AllPinsNamed}
          dispatch={(pin) =>
            updateDevice(
              { deviceid: parseInt(id, 10), multiplexer: { ...multiplexer, s3Pin: pin } },
              id
            )
          }
        />
      )}
    </DeviceCard>
  );
}
const cycleData = Object.keys(proto.CycleType).map((t) => ({
  label: `cycle.label.${t.toLowerCase()}`,
  value: t,
}));
const defaultCycleValues = (type: proto.CycleType) => {
  if (type === proto.CycleType.pickup) {
    return [0x1900, 0x4c00, 0x9600, 0xb200, 0xe500];
  }
  return type === proto.CycleType.slots ? [0, 1] : [0];
};
export function CycleDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const updateCycle = useConfigStore((state) => state.updateCycle);
  const setCycleSlotLabel = useConfigStore((state) => state.setCycleSlotLabel);
  const guiDevices = useConfigStore((state) => state.guiDevices);
  const { t } = useTranslation();
  const device = status.device;
  if (!device.cycle) {
    throw new Error('device null!');
  }
  const cycle = device.cycle;
  return (
    <DeviceCard
      title="cycle.title"
      id={id}
      image="covers/devices/cycle.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <Text size="xs" c="dimmed">
        {t('cycle.description')}
      </Text>
      <LabeledDropdown
        data={cycleData}
        label="cycle.type"
        value={`cycle.label.${proto.CycleType[cycle.type]}`}
        dispatch={(val) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              cycle: {
                ...cycle,
                type: parseInt(val, 10) + 1,
                values: defaultCycleValues(parseInt(val, 10) + 1),
              },
            },
            id
          )
        }
      />
      {cycle.type === proto.CycleType.custom && (
        <>
          <Input.Wrapper label={t('cycle.current_state')}>
            <SegmentedControl
              fullWidth
              data={cycle.values!.map((x, i) => ({ label: x.toString(), value: i.toString() }))!}
              value={status.cycleState.toString()}
              onChange={(val) => updateCycle(parseInt(id, 10), parseInt(val, 10))}
            />
          </Input.Wrapper>
          <TagsInput
            label={t('cycle.enter_value', 'Enter a value')}
            placeholder={t('cycle.enter_value_placeholder', 'Enter value')}
            splitChars={[',', ' ', '|']}
            withPillsReorder
            allowDuplicates
            value={cycle.values?.map((x) => x.toString())}
            onChange={(changed) => {
              updateDevice(
                {
                  deviceid: parseInt(id, 10),
                  cycle: {
                    ...cycle,
                    values: changed.filter((tag) => /^\d+$/.test(tag)).map((x) => parseInt(x, 10)),
                  },
                },
                id
              );
            }}
          />
        </>
      )}
      {cycle.type === proto.CycleType.slots && (
        <>
          <NumberInput
            label={t('cycle.slot_count')}
            description={t('cycle.slot_count_description')}
            min={2}
            max={64}
            allowDecimal={false}
            clampBehavior="strict"
            value={cycle.values?.length ?? 2}
            onChange={(val) => {
              const count = Math.max(2, Math.min(64, Number(val) || 2));
              updateDevice(
                {
                  deviceid: parseInt(id, 10),
                  cycle: {
                    ...cycle,
                    values: Array.from({ length: count }, (_, i) => i),
                  },
                },
                id
              );
            }}
          />
          <Input.Wrapper label={t('cycle.current_state')}>
            <SegmentedControl
              fullWidth
              data={cycle.values!.map((x, i) => ({
                label:
                  getCycleSlotLabel(Object.values(guiDevices), parseInt(id, 10), x, false) ||
                  x.toString(),
                value: i.toString(),
              }))}
              value={status.cycleState.toString()}
              onChange={(val) => updateCycle(parseInt(id, 10), parseInt(val, 10))}
            />
          </Input.Wrapper>
          {cycle.values!.map((x) => (
            <TextInput
              key={x}
              label={t('cycle.slot_name', { slot: x })}
              placeholder={x.toString()}
              value={getCycleSlotLabel(Object.values(guiDevices), parseInt(id, 10), x, false)}
              onChange={(event) =>
                setCycleSlotLabel(parseInt(id, 10), x, event.currentTarget.value)
              }
            />
          ))}
        </>
      )}
      {cycle.type === proto.CycleType.pickup && (
        <>
          <Input.Wrapper label={t('cycle.current_state')}>
            <SegmentedControl
              fullWidth
              data={cycle.values!.map((_, i) => ({
                label: t(`pickup.notch.${i}`),
                value: i.toString(),
              }))!}
              value={status.cycleState.toString()}
              onChange={(val) => updateCycle(parseInt(id, 10), parseInt(val, 10))}
            />
          </Input.Wrapper>
        </>
      )}
      <InputBehaviorHelpLink stepId="cycling" />
    </DeviceCard>
  );
}

// Fixed pairing ID the firmware keeps the Wiimote emulator's host under (0xFFFFFFFE as int32)
const WIIMOTE_HOST_PAIRING_ID = -2;

export function ToggleDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const updateToggle = useConfigStore((state) => state.updateToggle);
  const { t } = useTranslation();
  const device = status.device;
  if (!device.toggle) {
    throw new Error('device null!');
  }
  return (
    <DeviceCard
      title="toggle.title"
      id={id}
      image="covers/devices/toggle.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <Text size="xs" c="dimmed">
        {t('toggle.description')}
      </Text>
      <Input.Wrapper label={t('toggle.state')}>
        <SegmentedControl
          fullWidth
          data={[
            { value: 'off', label: t('toggle.off') },
            { value: 'on', label: t('toggle.on') },
          ]}
          value={status.toggleState ? 'on' : 'off'}
          onChange={(value) => updateToggle(parseInt(id, 10), value === 'on')}
        />
      </Input.Wrapper>
      <InputBehaviorHelpLink stepId="toggle" />
    </DeviceCard>
  );
}

function SNESDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.snes) {
    throw new Error('device null!');
  }
  const snes = device.snes;
  return (
    <DeviceCard
      connected={status.snesCntType !== proto.SNESControllerType.SNESControllerNone}
      type={proto.SNESControllerType[status.snesCntType]}
      type_prefix="snesCnt"
      title="devices.snes"
      image="covers/devices/snes.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <PinBox
        label="snes.clock_pin"
        pin={snes.clockPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), snes: { ...snes, clockPin: pin } }, id)
        }
      />
      <PinBox
        label="snes.data_pin"
        pin={snes.dataPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), snes: { ...snes, dataPin: pin } }, id)
        }
      />
      <PinBox
        label="snes.latch_pin"
        pin={snes.latchPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), snes: { ...snes, latchPin: pin } }, id)
        }
      />
    </DeviceCard>
  );
}
function JoybusDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.joybus) {
    throw new Error('device null!');
  }

  const joybus = device.joybus;
  return (
    <DeviceCard
      connected={status.joybusCntType !== proto.JoybusControllerType.JoybusControllerNone}
      type={proto.JoybusControllerType[status.joybusCntType]}
      type_prefix="joybusCnt"
      title="devices.joybus"
      image="covers/devices/joybus.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <Text size="sm" c="dimmed">
        {t('joybus.description')}
      </Text>
      <PinBox
        label="joybus.data_pin"
        pin={joybus.dataPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), joybus: { ...joybus, dataPin: pin } }, id)
        }
      />
    </DeviceCard>
  );
}
// Plain LEDs on the Pico's pins, grouped so one LED mapping can light several of them, eg as player LEDs
function GpioLedGroupDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.gpioLedGroup) {
    throw new Error('device null!');
  }
  const group = device.gpioLedGroup;
  const pins = group.pins ?? [];
  const update = (next: Partial<proto.IGpioLedGroupDevice>) =>
    updateDevice({ deviceid: parseInt(id, 10), gpioLedGroup: { ...group, ...next } }, id);
  const pwmShared = group.analog ? groupPwmShares(pins) : [];
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.gpioLedGroup"
      image="covers/devices/gpioLedGroup.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <Text size="sm" c="dimmed">
        {t('gpioLedGroup.description')}
      </Text>
      {pins.map((pin, i) => (
        <Group key={i} gap="xs" align="flex-end" wrap="nowrap">
          <Box style={{ flex: 1 }}>
            <PinBox
              label={t('gpioLedGroup.led', { led: i })}
              pin={pin}
              valid={LedPinsNamed}
              dispatch={(next) => update({ pins: pins.map((p, j) => (j === i ? next : p)) })}
            />
          </Box>
          <ActionIcon
            color="red"
            variant="subtle"
            mb={4}
            aria-label={t('gpioLedGroup.remove')}
            onClick={() => update({ pins: pins.filter((_, j) => j !== i) })}
          >
            <IconTrash style={{ width: '70%', height: '70%' }} />
          </ActionIcon>
        </Group>
      ))}
      <Button
        variant="light"
        leftSection={<IconPlus size={16} />}
        disabled={pins.length >= 32}
        onClick={() => update({ pins: [...pins, -1] })}
      >
        {t('gpioLedGroup.add')}
      </Button>
      <Switch
        label={t('gpioLedGroup.analog')}
        description={t('gpioLedGroup.analog_desc')}
        checked={!!group.analog}
        onChange={(event) => update({ analog: event.currentTarget.checked })}
      />
      {pwmShared.length > 0 && (
        <Text size="xs" c="yellow">
          {t('gpioLedGroup.pwm_shared', { pins: pwmShared.map((pin) => `GP${pin}`).join(', ') })}
        </Text>
      )}
      <Switch
        label={t('leds.invert')}
        description={t('leds.invert_desc')}
        checked={!!group.inverted}
        onChange={(event) => update({ inverted: event.currentTarget.checked })}
      />
    </DeviceCard>
  );
}
// Where an input a device holds is connected: a pin read as analog (eg a piezo) or digital (a switch), or with
// channels, a channel of a multiplexer or ADS1115, or an MPR121 electrode
function InputSourceFields({
  input,
  channels = false,
  dispatch,
}: {
  input: proto.IInput;
  channels?: boolean;
  dispatch: (input: proto.IInput) => void;
}) {
  const gpioCount = useConfigStore((state) => state.gpioCount);
  const sources = useConfigStore(
    useShallow((state) =>
      channels
        ? Object.values(state.deviceStatus).filter(
            (d) => d.device.multiplexer || d.device.ads1115 || d.device.mpr121
          )
        : []
    )
  );
  // Named as everywhere else devices are picked, with their pins to tell two of a kind apart
  const sourceOptions = [
    { value: 'analog', label: t('input_source.analog') },
    { value: 'digital', label: t('input_source.digital') },
    ...sources.map((source) => {
      const pins = DeviceStatus.pins(source).map((pin) => `GP${pin}`);
      return {
        value: source.id,
        label: pins.length
          ? `${DeviceStatus.title(source)} (${pins.join(', ')})`
          : DeviceStatus.title(source),
      };
    }),
  ];
  const source = input.gpio
    ? input.gpio.analog
      ? 'analog'
      : 'digital'
    : `${input.multiplexer?.deviceid ?? input.ads1115?.deviceid ?? input.mpr121?.deviceid ?? 'analog'}`;
  // Switching between analog and digital keeps the pin, where it can
  const inputFor = (next: string): proto.IInput => {
    const pin = input.gpio?.pin ?? -1;
    if (next === 'analog') {
      return analogPinInput(isAnalogPin(pin, gpioCount) ? pin : -1);
    }
    if (next === 'digital') {
      return digitalPinInput(pin);
    }
    const sourceDevice = sources.find((d) => d.id === next)?.device;
    const deviceid = Number(next);
    if (sourceDevice?.multiplexer) {
      return { multiplexer: { deviceid, channel: 0 } };
    }
    if (sourceDevice?.mpr121) {
      return {
        mpr121: {
          deviceid,
          pin: 0,
          mode: proto.Mpr121PinMode.Touch,
          pinMode: proto.PinMode.Floating,
        },
      };
    }
    return { ads1115: { deviceid, channel: 0 } };
  };
  const channelCount = input.ads1115
    ? 4
    : sources.find((d) => d.device.deviceid === input.multiplexer?.deviceid)?.device.multiplexer
          ?.sixteenChannel
      ? 16
      : 8;
  const channel = input.multiplexer?.channel ?? input.ads1115?.channel ?? 0;
  const gpio = input.gpio ?? (channels ? undefined : analogPinInput().gpio!);
  return (
    <Group gap="xs" align="flex-start" wrap="nowrap">
      <Select
        style={{ flex: 1 }}
        label={t('input_source.label')}
        data={sourceOptions}
        value={source}
        allowDeselect={false}
        onChange={(value) => value != null && value !== source && dispatch(inputFor(value))}
      />
      <Stack gap="xs" style={{ flex: 1 }}>
        {gpio && (
          <PinBox
            label={t('input_source.pin')}
            pin={gpio.pin}
            valid={gpio.analog ? AnalogPinsNamed : AllPinsNamed}
            dispatch={(pin) => dispatch({ gpio: { ...gpio, pin } })}
          />
        )}
        {gpio && !gpio.analog && (
          <Select
            label={t('gpio.mode.label')}
            data={[proto.PinMode.PullUp, proto.PinMode.PullDown, proto.PinMode.Floating].map(
              (pinMode) => ({
                value: `${pinMode}`,
                label: t(`gpio.mode.${proto.PinMode[pinMode]}`),
              })
            )}
            value={`${gpio.pinMode}`}
            allowDeselect={false}
            onChange={(value) =>
              value != null && dispatch({ gpio: { ...gpio, pinMode: Number(value) } })
            }
          />
        )}
        {input.mpr121 && <RegisteredInputEditor input={input} dispatch={dispatch} />}
        {(input.multiplexer || input.ads1115) && (
          <Select
            label={t('input_source.channel')}
            data={Array.from({ length: channelCount }, (_, c) => `${c}`)}
            value={`${channel}`}
            allowDeselect={false}
            onChange={(value) =>
              value != null &&
              dispatch(
                input.multiplexer
                  ? { multiplexer: { ...input.multiplexer, channel: Number(value) } }
                  : { ads1115: { ...input.ads1115!, channel: Number(value) } }
              )
            }
          />
        )}
      </Stack>
    </Group>
  );
}
// One input as a device, so it can sync its calibration across profiles. It's named by its pin's label.
function SingleInputDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  const input = device.singleInput?.input ?? analogPinInput();
  // Named by its pin's label
  const pin = input.gpio?.pin ?? -1;
  const name = useConfigStore((state) => pinName(state, pin));
  if (!device.singleInput) {
    throw new Error('device null!');
  }
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.singleInput"
      displayTitle={name}
      image="covers/devices/singleInput.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <Text size="sm" c="dimmed">
        {t('singleInput.description')}
      </Text>
      <TextInput
        label={t('singleInput.name')}
        description={t(pin >= 0 ? 'singleInput.name_desc' : 'singleInput.name_no_pin')}
        placeholder={t('devices.singleInput')}
        value={name}
        disabled={pin < 0}
        onChange={(event) => setPinName(pin, event.currentTarget.value)}
      />
      <InputSourceFields
        input={input}
        dispatch={(next) => {
          updateDevice({ deviceid: parseInt(id, 10), singleInput: { input: next } }, id);
          // The name goes with the input to its new pin, where it can
          const nextPin = next.gpio?.pin ?? -1;
          if (name && nextPin !== pin) {
            labelPin(nextPin, name, pin);
          }
        }}
      />
    </DeviceCard>
  );
}
// Drum pads set up once for every drum layout: each one's input, and the calibration mappings on it start from
// (and share, while the kit syncs calibration)
function DrumKitDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const profiles = useConfigStore((state) => state.config.profiles);
  const device = status.device;
  if (!device.drumKit) {
    throw new Error('device null!');
  }
  const kit = device.drumKit;
  const pads = kit.pads ?? [];
  const deviceid = parseInt(id, 10);
  const typeName = (type: proto.DrumPadType) => t(`drumKit.types.${DRUM_PAD_TYPES[type].key}`);
  const update = (next: Partial<proto.IDrumKitDevice>) =>
    updateDevice({ deviceid, drumKit: { ...kit, ...next } }, id);
  const updatePad = (padId: number, next: Partial<proto.IDrumPad>) =>
    update({ pads: pads.map((pad) => (pad.id === padId ? { ...pad, ...next } : pad)) });
  const typeOptions = Object.keys(DRUM_PAD_TYPES).map((type) => ({
    value: type,
    label: typeName(Number(type)),
  }));
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.drumKit"
      image="covers/devices/drumKit.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <Text size="sm" c="dimmed">
        {t('drumKit.description')}
      </Text>
      {pads.length === 0 && (
        <Group gap="xs">
          {(['gh', 'rb'] as const).map((template) => (
            <Button
              key={template}
              variant="light"
              onClick={() => update({ pads: templatePads(template) })}
            >
              {t(`drumKit.template.${template}`)}
            </Button>
          ))}
        </Group>
      )}
      {pads.map((pad, i) => {
        const padId = pad.id ?? 0;
        const input = pad.input ?? {};
        const used = countPadMappings(profiles, deviceid, padId);
        return (
          <Stack key={padId} gap={4}>
            <Group gap="xs" align="flex-end" wrap="nowrap">
              <Badge color={DRUM_PAD_TYPES[pad.type ?? 0].color} mb={8} circle>
                {i + 1}
              </Badge>
              <Select
                style={{ flex: 1 }}
                label={t('drumKit.type')}
                data={typeOptions}
                value={String(pad.type ?? 0)}
                allowDeselect={false}
                onChange={(value) => value != null && updatePad(padId, { type: Number(value) })}
              />
              <ActionIcon
                color="red"
                variant="subtle"
                mb={4}
                aria-label={t('drumKit.remove')}
                onClick={() => update({ pads: pads.filter((p) => p.id !== pad.id) })}
              >
                <IconTrash style={{ width: '70%', height: '70%' }} />
              </ActionIcon>
            </Group>
            <Box pl={34}>
              <InputSourceFields
                input={input}
                channels
                dispatch={(next) => updatePad(padId, { input: next })}
              />
            </Box>
            <Text size="xs" c="dimmed" pl={34}>
              {t('drumKit.used', { count: used })}
            </Text>
          </Stack>
        );
      })}
      <Button
        variant="light"
        leftSection={<IconPlus size={16} />}
        disabled={pads.length >= MAX_DRUM_PADS}
        onClick={() =>
          update({
            pads: [...pads, newDrumPad(nextPadId(kit), proto.DrumPadType.DrumPadOther)],
          })
        }
      >
        {t('drumKit.add')}
      </Button>
      <Text size="xs" c="dimmed">
        {t('drumKit.calibrate_hint')}
      </Text>
    </DeviceCard>
  );
}
function DMXDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.dmx) {
    throw new Error('device null!');
  }

  const dmx = device.dmx;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.dmx"
      image="covers/devices/dmx.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <PinBox
        label="dmx.pin"
        pin={dmx.pin}
        valid={AllPinsNamed}
        dispatch={(pin) => updateDevice({ deviceid: parseInt(id, 10), dmx: { ...dmx, pin } }, id)}
      />
      <NumberInput
        label={t('dmx.channelCount')}
        min={1}
        max={512}
        value={dmx.channelCount}
        onChange={(e) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              dmx: { ...dmx, channelCount: parseInt(e.toString(), 10) },
            },
            id
          )
        }
      />
    </DeviceCard>
  );
}
const xbox360RfTypes = [
  { label: 'xbox360Rf.type.fat', value: proto.Xbox360RfModuleType.Xbox360RfFat.toString() },
  { label: 'xbox360Rf.type.slim', value: proto.Xbox360RfModuleType.Xbox360RfSlim.toString() },
];
function Xbox360RfDevice({ id }: { id: string }) {
  const { t } = useTranslation();
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const scanning = useConfigStore((state) => state.scanningBluetooth);
  const sync = useConfigStore((state) => state.scanBluetooth);
  const device = status.device;
  if (!device.xbox360Rf) {
    throw new Error('device null!');
  }
  const rf = device.xbox360Rf;
  const update = (changes: Partial<proto.IXbox360RfDevice>) =>
    updateDevice({ deviceid: parseInt(id, 10), xbox360Rf: { ...rf, ...changes } }, id);
  return (
    <DeviceCard
      title="devices.xbox360Rf"
      image="covers/devices/xbox360Rf.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <Text size="sm" c="dimmed">
        {t('xbox360Rf.description')}
      </Text>
      <LabeledSegmentedControl
        label="xbox360Rf.type.label"
        description="xbox360Rf.type.description"
        data={xbox360RfTypes}
        value={rf.type.toString()}
        dispatch={(value) => update({ type: parseInt(value, 10) })}
      />
      <PinBox
        label="xbox360Rf.data_pin"
        pin={rf.dataPin}
        valid={AllPinsNamed}
        dispatch={(dataPin) => update({ dataPin })}
      />
      <PinBox
        label="xbox360Rf.clock_pin"
        pin={rf.clockPin}
        valid={AllPinsNamed}
        dispatch={(clockPin) => update({ clockPin })}
      />
      <PinBox
        label="xbox360Rf.sync_pin"
        pin={rf.syncPin ?? -1}
        optional
        valid={AllPinsNamed}
        dispatch={(syncPin) => update({ syncPin })}
      />
      <Switch
        mt="md"
        label={t('xbox360Rf.custom_leds.label')}
        description={t('xbox360Rf.custom_leds.description')}
        checked={!!rf.customLeds}
        onChange={(event) => update({ customLeds: event.currentTarget.checked })}
      />
      <Button mt="md" size="xs" loading={scanning} disabled={scanning} onClick={sync}>
        {t('xbox360Rf.sync')}
      </Button>
    </DeviceCard>
  );
}
function PowerManagementDevice({ id }: { id: string }) {
  const { t } = useTranslation();
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.powerManagement) {
    throw new Error('device null!');
  }
  const power = device.powerManagement;
  const update = (changes: Partial<proto.IPowerManagementDevice>) =>
    updateDevice({ deviceid: parseInt(id, 10), powerManagement: { ...power, ...changes } }, id);
  const ms = (
    key: keyof proto.IPowerManagementDevice,
    label: string,
    description?: string,
    unit = 'ms'
  ) => (
    <NumberInput
      mt="xs"
      label={t(label)}
      description={description && t(description)}
      suffix={` ${unit}`}
      min={0}
      value={(power[key] as number | null | undefined) ?? 0}
      onChange={(val) => update({ [key]: Number(val) || 0 })}
    />
  );
  const heartbeat = (power.heartbeatPin ?? -1) >= 0;
  const inactivity = (power.inactivityPin ?? -1) >= 0;
  return (
    <DeviceCard
      title="devices.powerManagement"
      image="covers/devices/powerManagement.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <Text size="sm" c="dimmed">
        {t('powerManagement.description')}
      </Text>
      <Divider my="md" />
      <Title order={5}>{t('powerManagement.heartbeat.title')}</Title>
      <Text size="xs" c="dimmed">
        {t('powerManagement.heartbeat.description')}
      </Text>
      <PinBox
        label="powerManagement.pin"
        pin={power.heartbeatPin ?? -1}
        optional
        valid={AllPinsNamed}
        dispatch={(heartbeatPin) => update({ heartbeatPin })}
      />
      {heartbeat && (
        <>
          <Switch
            mt="xs"
            label={t('powerManagement.invert')}
            checked={!!power.heartbeatInvert}
            onChange={(event) => update({ heartbeatInvert: event.currentTarget.checked })}
          />
          {ms('heartbeatPeriodMs', 'powerManagement.heartbeat.period')}
          {ms('heartbeatPulseMs', 'powerManagement.pulse_length')}
          {ms(
            'heartbeatTimeoutMs',
            'powerManagement.heartbeat.timeout',
            'powerManagement.heartbeat.timeout_description'
          )}
        </>
      )}
      <Divider my="md" />
      <Title order={5}>{t('powerManagement.inactivity.title')}</Title>
      <Text size="xs" c="dimmed">
        {t('powerManagement.inactivity.description')}
      </Text>
      <PinBox
        label="powerManagement.pin"
        pin={power.inactivityPin ?? -1}
        optional
        valid={AllPinsNamed}
        dispatch={(inactivityPin) => update({ inactivityPin })}
      />
      {inactivity && (
        <>
          <Switch
            mt="xs"
            label={t('powerManagement.invert')}
            checked={!!power.inactivityInvert}
            onChange={(event) => update({ inactivityInvert: event.currentTarget.checked })}
          />
          <Switch
            mt="xs"
            label={t('powerManagement.inactivity.not_on_usb')}
            checked={!!power.inactivityNotOnUsb}
            onChange={(event) => update({ inactivityNotOnUsb: event.currentTarget.checked })}
          />
          {ms('inactivityTimeoutMs', 'powerManagement.inactivity.timeout')}
          {ms(
            'inactivityPulseCount',
            'powerManagement.inactivity.pulse_count',
            'powerManagement.inactivity.pulse_count_description',
            ''
          )}
          {(power.inactivityPulseCount ?? 0) > 0 && (
            <>
              {ms('inactivityPulsePeriodMs', 'powerManagement.inactivity.pulse_period')}
              {ms('inactivityPulseMs', 'powerManagement.pulse_length')}
            </>
          )}
        </>
      )}
    </DeviceCard>
  );
}
// Two pins in a row, so both have to be on the chip
const usbHostValidPins: { [pin: number]: PinOption } = Object.fromEntries(
  Object.entries(AllPinsNamed)
    .filter(([pin, _]) => AllPinsNamed[(Number(pin) + 1).toString()])
    .map(([pin, option]) => [pin, { ...option, lastPin: Number(pin) + 1 }])
);
const usbHostData = [
  { label: 'usb.selector.dpFirst', value: 'false' },
  { label: 'usb.selector.dmFirst', value: 'true' },
];
// Turns off a wireless controller listed as connected to the USB host port or over bluetooth
function TurnOffControllerButton({ sourceId }: { sourceId: number | null | undefined }) {
  const { t } = useTranslation();
  const turnOffController = useConfigStore((state) => state.turnOffController);
  if (sourceId == null) {
    return null;
  }
  const label = t('devices.turn_off_controller', 'Turn off');
  return (
    <Tooltip label={label}>
      <ActionIcon variant="subtle" aria-label={label} onClick={() => turnOffController(sourceId)}>
        <IconPower size={16} />
      </ActionIcon>
    </Tooltip>
  );
}

function USBHostDevice({ id }: { id: string }) {
  const { t } = useTranslation();
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const addDevice = useConfigStore((state) => state.addDevice);
  const hasBluetoothDevice = useConfigStore((state) =>
    Object.values(state.deviceStatus).some((x) => x.type === 'bt')
  );
  const device = status.device;
  if (!device.usbHost) {
    throw new Error('device null!');
  }
  const usbHost = device.usbHost;
  // Unset is no second port. -1 is a second port whose pins haven't been picked yet
  const secondPort = usbHost.secondFirstPin != null;
  const secondPin = usbHost.secondFirstPin ?? -1;
  const usbDevices = Object.values(status.usbDevices);
  // A Bluetooth adapter on the host port does nothing until a Bluetooth device is configured
  const needsBluetoothDevice = usbDevices.some((x) => x.bluetoothAdapter) && !hasBluetoothDevice;
  return (
    <DeviceCard
      connected={Object.values(status.usbDevices).length !== 0}
      title="devices.usbHost"
      image="covers/devices/usbHost.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      {needsBluetoothDevice && (
        <Group justify="space-between" mt="md" wrap="nowrap">
          <Text size="sm" c="yellow">
            {t('devices.usb_bluetooth_adapter_unconfigured.description')}
          </Text>
          <Button
            size="xs"
            variant="light"
            color="yellow"
            style={{ flexShrink: 0 }}
            onClick={() => addDevice('bt')}
          >
            {t('devices.usb_bluetooth_adapter_unconfigured.button')}
          </Button>
        </Group>
      )}
      {usbDevices.length > 0 && (
        <>
          <Divider my="md" />
          <Title order={5} mb="xs">
            {t('devices.connected_devices', 'Connected Devices')}
          </Title>
          <Table mb="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('devices.usb_device_name')}</Table.Th>
                <Table.Th>{t('devices.usb_device_type')}</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {usbDevices.map((x) => {
                const subtypeName = proto.SubType[x.subtype];
                const hasControllerType =
                  x.subtype !== proto.SubType.Unknown && subtypeName !== undefined;
                return (
                  <Table.Tr key={usbDeviceKey(x)}>
                    <Table.Td>
                      {x.name ||
                        (x.bluetoothAdapter
                          ? t('devices.usb_bluetooth_adapter', 'Bluetooth Adapter')
                          : '-')}
                    </Table.Td>
                    <Table.Td>
                      {x.bluetoothAdapter ? (
                        <Badge size="xs" variant="outline" color="blue">
                          {t('devices.usb_bluetooth_adapter', 'Bluetooth Adapter')}
                        </Badge>
                      ) : !hasControllerType ? (
                        '-'
                      ) : (
                        <Badge size="xs" variant="outline">
                          {t(`subType.${subtypeName}`, subtypeName)}
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {x.canTurnOff && <TurnOffControllerButton sourceId={x.sourceId} />}
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </>
      )}
      <PinBox
        label={usbHost.dmFirst ? 'usb.dm.label' : 'usb.dp.label'}
        pin={usbHost.firstPin}
        valid={usbHostValidPins}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), usbHost: { ...usbHost, firstPin: pin } }, id)
        }
      />
      <PinBox
        label={usbHost.dmFirst ? 'usb.dp.label' : 'usb.dm.label'}
        pin={usbHost.firstPin + 1}
        valid={AllPinsNamed}
      />
      <LabeledSegmentedControl
        data={usbHostData}
        value={usbHost.dmFirst.toString()}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), usbHost: { ...usbHost, dmFirst: val === 'true' } },
            id
          )
        }
        label="usb.selector.label"
        description="usb.selector.description"
      />
      <Switch
        mt="md"
        label={t('usb.secondPort.label')}
        description={t('usb.secondPort.description')}
        checked={secondPort}
        onChange={(e) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              usbHost: {
                ...usbHost,
                secondFirstPin: e.target.checked ? -1 : null,
                secondDmFirst: e.target.checked ? false : null,
              },
            },
            id
          )
        }
      />
      {secondPort && (
        <>
          <PinBox
            label={usbHost.secondDmFirst ? 'usb.secondPort.dm' : 'usb.secondPort.dp'}
            pin={secondPin}
            valid={usbHostValidPins}
            dispatch={(pin) =>
              updateDevice(
                { deviceid: parseInt(id, 10), usbHost: { ...usbHost, secondFirstPin: pin } },
                id
              )
            }
          />
          <PinBox
            label={usbHost.secondDmFirst ? 'usb.secondPort.dp' : 'usb.secondPort.dm'}
            pin={secondPin < 0 ? -1 : secondPin + 1}
            valid={AllPinsNamed}
          />
          <LabeledSegmentedControl
            data={usbHostData}
            value={(usbHost.secondDmFirst ?? false).toString()}
            dispatch={(val) =>
              updateDevice(
                {
                  deviceid: parseInt(id, 10),
                  usbHost: { ...usbHost, secondDmFirst: val === 'true' },
                },
                id
              )
            }
            label="usb.selector.label"
            description="usb.selector.description"
          />
        </>
      )}
      <Switch
        mt="md"
        label={t('usb.hostPower.label')}
        description={t('usb.hostPower.description')}
        checked={usbHost.enable5v}
        onChange={(e) =>
          updateDevice(
            { deviceid: parseInt(id, 10), usbHost: { ...usbHost, enable5v: e.target.checked } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
function USBHubOutputDevice({ id }: { id: string }) {
  const { t } = useTranslation();
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  // PIO-USB can be a host or the hub, so a USB host on this pico (not a secondary one) stops it
  const hasLocalUsbHost = useConfigStore((state) =>
    Object.values(state.deviceStatus).some((x) => x.type === 'usbHost' && !x.parentId)
  );
  const device = status.device;
  if (!device.usbHubOutput) {
    throw new Error('device null!');
  }
  const hub = device.usbHubOutput;
  const update = (changes: Partial<proto.IUsbHubOutputDevice>) =>
    updateDevice(
      {
        deviceid: parseInt(id, 10),
        usbHubOutput: { ...hub, ...changes } as proto.IUsbHubOutputDevice,
      },
      id
    );
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.usbHubOutput"
      image="covers/devices/usbHost.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <Text size="sm" c="dimmed" mt="xs">
        {t('usbHubOutput.description')}
      </Text>
      {hasLocalUsbHost && (
        <Text size="sm" c="yellow" mt="xs">
          {t('usbHubOutput.usb_host_conflict')}
        </Text>
      )}
      <PinBox
        label={hub.dmFirst ? 'usb.dm.label' : 'usb.dp.label'}
        pin={hub.firstPin}
        valid={usbHostValidPins}
        dispatch={(pin) => update({ firstPin: pin })}
      />
      <PinBox
        label={hub.dmFirst ? 'usb.dp.label' : 'usb.dm.label'}
        pin={hub.firstPin + 1}
        valid={AllPinsNamed}
      />
      <LabeledSegmentedControl
        data={usbHostData}
        value={hub.dmFirst.toString()}
        dispatch={(val) => update({ dmFirst: val === 'true' })}
        label="usb.selector.label"
        description="usb.selector.description"
      />
      <Switch
        mt="md"
        label={t('usbHubOutput.sharesNativePins.label')}
        description={t('usbHubOutput.sharesNativePins.description')}
        checked={hub.sharesNativePins ?? false}
        onChange={(e) => update({ sharesNativePins: e.target.checked })}
      />
      {!hub.sharesNativePins && (
        <>
          <PinBox
            label="usbHubOutput.pullupPin.label"
            pin={hub.pullupPin ?? -1}
            valid={AllPinsNamed}
            optional
            dispatch={(pin) => update({ pullupPin: pin })}
          />
          <Text size="xs" c="dimmed">
            {t('usbHubOutput.pullupPin.description')}
          </Text>
        </>
      )}
      <Text size="sm" c="dimmed" mt="md">
        {t('usbHubOutput.ps4_auth')}
      </Text>
    </DeviceCard>
  );
}
function WiiEmulationDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.wiiEmulation) {
    throw new Error('device null!');
  }
  const wiiEmulation = device.wiiEmulation;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.wiiEmulation"
      image="covers/devices/wii.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <I2CDevice
        device={wiiEmulation.i2c}
        dispatch={(val) =>
          updateDevice(
            { deviceid: parseInt(id, 10), wiiEmulation: { ...wiiEmulation, i2c: val } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
const joybusConsoles = [
  {
    label: 'joybusEmulation.console.gamecube',
    value: proto.JoybusConsole.JoybusConsoleGameCube.toString(),
  },
  { label: 'joybusEmulation.console.n64', value: proto.JoybusConsole.JoybusConsoleN64.toString() },
];
function JoybusEmulationDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.joybusEmulation) {
    throw new Error('device null!');
  }
  const joybusEmulation = device.joybusEmulation;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.joybusEmulation"
      image="covers/devices/joybus.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <LabeledSegmentedControl
        label="joybusEmulation.console.label"
        description="joybusEmulation.console.description"
        data={joybusConsoles}
        value={(joybusEmulation.console ?? proto.JoybusConsole.JoybusConsoleGameCube).toString()}
        dispatch={(value) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              joybusEmulation: { ...joybusEmulation, console: parseInt(value, 10) },
            },
            id
          )
        }
      />
      <PinBox
        label="joybus.data_pin"
        pin={joybusEmulation.dataPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), joybusEmulation: { ...joybusEmulation, dataPin: pin } },
            id
          )
        }
      />
    </DeviceCard>
  );
}
const snesConsoles = [
  { label: 'snesEmulation.console.snes', value: proto.SNESConsole.SNESConsoleSNES.toString() },
  { label: 'snesEmulation.console.nes', value: proto.SNESConsole.SNESConsoleNES.toString() },
];
function SNESEmulationDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.snesEmulation) {
    throw new Error('device null!');
  }
  const snesEmulation = device.snesEmulation;
  const update = (changes: Partial<proto.ISNESEmulationDevice>) =>
    updateDevice(
      { deviceid: parseInt(id, 10), snesEmulation: { ...snesEmulation, ...changes } },
      id
    );
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.snesEmulation"
      image="covers/devices/snes.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <LabeledSegmentedControl
        label="snesEmulation.console.label"
        description="snesEmulation.console.description"
        data={snesConsoles}
        value={snesEmulation.console.toString()}
        dispatch={(value) => update({ console: parseInt(value, 10) })}
      />
      <PinBox
        label="snes.clock_pin"
        pin={snesEmulation.clockPin}
        valid={AllPinsNamed}
        dispatch={(clockPin) => update({ clockPin })}
      />
      <PinBox
        label="snes.data_pin"
        pin={snesEmulation.dataPin}
        valid={AllPinsNamed}
        dispatch={(dataPin) => update({ dataPin })}
      />
      <PinBox
        label="snes.latch_pin"
        pin={snesEmulation.latchPin}
        valid={AllPinsNamed}
        dispatch={(latchPin) => update({ latchPin })}
      />
    </DeviceCard>
  );
}
function EncoderDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.encoder) {
    throw new Error('device null!');
  }
  const encoder = device.encoder;
  return (
    <DeviceCard
      title="devices.encoder"
      image="covers/devices/encoder.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <PinBox
        label="encoder.data_pin"
        pin={encoder.dataPin}
        valid={usbHostValidPins}
        dispatch={(pin) =>
          updateDevice({ deviceid: parseInt(id, 10), encoder: { ...encoder, dataPin: pin } }, id)
        }
      />
      <PinBox label="encoder.clock_pin" pin={encoder.dataPin + 1} valid={usbHostValidPins} />
      <NumberInput
        label={t('encoder.divisor')}
        min={1}
        max={4}
        value={encoder.divisor || 1}
        onChange={(e) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              encoder: { ...encoder, divisor: parseInt(e.toString(), 10) },
            },
            id
          )
        }
      />

      <NumberInput
        label={t('encoder.deltaRate')}
        min={1}
        max={512}
        value={encoder.deltaRate || 0}
        onChange={(e) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              encoder: { ...encoder, deltaRate: parseInt(e.toString(), 10) },
            },
            id
          )
        }
      />
    </DeviceCard>
  );
}
// Opens the scanner that finds a matrix or switch network's pins from its buttons. It can only scan this
// pico's own pins, not a secondary pico's.
function ScanWiringButton({ id }: { id: string }) {
  const { t } = useTranslation();
  const ownPins = useConfigStore((state) => !state.simpleMode && !state.deviceStatus[id].parentId);
  return ownPins ? (
    <Stack gap={4} mt="sm" align="flex-start">
      <Button
        component={Link}
        to={`/matrix-scanner?device=${id}`}
        variant="light"
        leftSection={<IconSearch size={16} />}
      >
        {t('matrixScanner.open')}
      </Button>
      <Text size="xs" c="dimmed">
        {t('matrixScanner.openHint')}
      </Text>
    </Stack>
  ) : null;
}

function SwitchNetworkDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const gpioCount = useConfigStore((state) => state.gpioCount);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const { t } = useTranslation();
  const device = status.device;
  if (!device.switchNetwork) {
    throw new Error('device null!');
  }
  const network = device.switchNetwork;
  const buttons = network.buttons ?? [];
  const networkPins = switchNetworkPins(network);
  const networkPinOptions = Object.fromEntries(
    Object.entries(AllPinsNamed).filter(([pin, _]) => networkPins.includes(parseInt(pin, 10)))
  );

  const updateNetwork = (next: proto.ISwitchNetworkDevice) =>
    updateDevice({ deviceid: parseInt(id, 10), switchNetwork: next }, id);

  return (
    <DeviceCard
      title="devices.switchNetwork"
      image="covers/devices/matrix.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <MultiSelect
        label={t('switchNetwork.pins')}
        value={networkPins.map((pin) => pin.toString())}
        data={Object.entries(AllPinsNamed)
          .filter(([, pin]) => pin.pin < gpioCount)
          .map(([value, pin]) => ({
            value,
            label: t(pin.label, pin),
          }))}
        clearable
        maxValues={32}
        searchable
        onChange={(val) =>
          updateNetwork(
            withSwitchNetworkPins(
              network,
              val.map((pin) => parseInt(pin, 10))
            )
          )
        }
      />
      <ScanWiringButton id={id} />
      <Stack mt="md">
        <Text fw={500}>{t('switchNetwork.buttons')}</Text>
        {buttons.map((button, index) => (
          <Group key={index} grow align="end">
            <PinBox
              label={t('switchNetwork.pin')}
              pin={button.pin}
              valid={networkPinOptions}
              dispatch={(pin) => {
                const next = [...buttons];
                next[index] = { ...next[index], pin };
                updateNetwork({ ...network, buttons: next });
              }}
            />
            <PinBox
              label={t('switchNetwork.other_pin')}
              pin={button.otherPin}
              valid={networkPinOptions}
              dispatch={(otherPin) => {
                const next = [...buttons];
                next[index] = { ...next[index], otherPin };
                updateNetwork({ ...network, buttons: next });
              }}
            />
            <ActionIcon
              color="red"
              onClick={() =>
                updateNetwork({
                  ...network,
                  buttons: buttons.filter((_, buttonIndex) => buttonIndex !== index),
                })
              }
            >
              <IconTrash style={{ width: '70%', height: '70%' }} />
            </ActionIcon>
          </Group>
        ))}
        <Button
          leftSection={<IconPlus size={16} />}
          onClick={() =>
            updateNetwork({
              ...network,
              buttons: [...buttons, { pin: -1, otherPin: -1 }],
            })
          }
        >
          {t('switchNetwork.addButton')}
        </Button>
      </Stack>
    </DeviceCard>
  );
}

function MatrixDevice({ id }: { id: string }) {
  const gpioCount = useConfigStore((state) => state.gpioCount);
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const { t } = useTranslation();
  const device = status.device;
  if (!device.matrix) {
    throw new Error('device null!');
  }
  const matrix = device.matrix;
  return (
    <DeviceCard
      title="devices.matrix"
      image="covers/devices/matrix.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <MultiSelect
        label={t('matrix.output_pins')}
        value={matrixPins(matrix, 'out').map((x) => x.toString())}
        data={Object.entries(AllPinsNamed)
          .filter(([, pin]) => pin.pin < gpioCount)
          .map((item) => ({
            value: item[0],
            label: t(item[1].label, item[1]),
          }))}
        clearable
        maxValues={32}
        onChange={(val) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              matrix: withMatrixPins(
                matrix,
                'out',
                val.map((x) => parseInt(x, 10))
              ),
            },
            id
          )
        }
        searchable
      />
      <MultiSelect
        label={t('matrix.input_pins')}
        value={matrixPins(matrix, 'in').map((x) => x.toString())}
        data={Object.entries(AllPinsNamed)
          .filter(([, pin]) => pin.pin < gpioCount)
          .map((item) => ({
            value: item[0],
            label: t(item[1].label, item[1]),
          }))}
        clearable
        maxValues={32}
        onChange={(val) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              matrix: withMatrixPins(
                matrix,
                'in',
                val.map((x) => parseInt(x, 10))
              ),
            },
            id
          )
        }
        searchable
      />
      <ScanWiringButton id={id} />
      <Switch
        mt="md"
        label={t('matrix.active_low')}
        checked={matrix.activeLow ?? false}
        onChange={(event) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              matrix: { ...matrix, activeLow: event.currentTarget.checked },
            },
            id
          )
        }
      />
    </DeviceCard>
  );
}

function PSXEmulationDevice({ id }: { id: string }) {
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const device = status.device;
  if (!device.psxEmulation) {
    throw new Error('device null!');
  }
  const psxEmulation = device.psxEmulation;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.psxEmulation"
      image="covers/devices/psx.svg"
      deleteDevice={() => deleteDevice(id)}
    >
      <PinBox
        label="psx.data.pin"
        pin={psxEmulation.dataPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), psxEmulation: { ...psxEmulation, dataPin: pin } },
            id
          )
        }
      />
      <PinBox
        label="psx.command.pin"
        pin={psxEmulation.commandPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), psxEmulation: { ...psxEmulation, commandPin: pin } },
            id
          )
        }
      />
      <PinBox
        label="psx.clock.pin"
        pin={psxEmulation.clockPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), psxEmulation: { ...psxEmulation, clockPin: pin } },
            id
          )
        }
      />
      <PinBox
        label="psx.attention.pin"
        pin={psxEmulation.attentionPin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), psxEmulation: { ...psxEmulation, attentionPin: pin } },
            id
          )
        }
      />
      <PinBox
        label="psx.acknowledge.pin"
        pin={psxEmulation.acknowledgePin}
        valid={AllPinsNamed}
        dispatch={(pin) =>
          updateDevice(
            { deviceid: parseInt(id, 10), psxEmulation: { ...psxEmulation, acknowledgePin: pin } },
            id
          )
        }
      />
    </DeviceCard>
  );
}

// Where the board's CYW43 wireless chip is wired. Pico W / Pico 2 W are the default; RP2350B boards like the Waveshare
// RP2350B-Plus-W use other pins, and other boards can give theirs.
function WirelessPinsSettings({
  bt,
  update,
}: {
  bt: proto.IBluetoothDevice;
  update: (changes: Partial<proto.IBluetoothDevice>) => void;
}) {
  const { t } = useTranslation();
  const gpioCount = useConfigStore((state) => state.gpioCount);
  const preset = bt.wirelessPins ?? proto.WirelessPins.WirelessPinsPicoW;
  const pins = wirelessChipPins(bt);
  const rp2350b = gpioCount > DEFAULT_GPIO_COUNT;
  const options = [
    {
      value: `${proto.WirelessPins.WirelessPinsPicoW}`,
      label: t('devices.bluetooth_wireless_pins.pico_w'),
    },
    {
      value: `${proto.WirelessPins.WirelessPinsWaveshareRp2350bPlusW}`,
      label: t('devices.bluetooth_wireless_pins.waveshare_rp2350b_plus_w'),
      // GP36 - GP39 only exist on an RP2350B
      disabled: !rp2350b && preset !== proto.WirelessPins.WirelessPinsWaveshareRp2350bPlusW,
    },
    {
      value: `${proto.WirelessPins.WirelessPinsCustom}`,
      label: t('devices.bluetooth_wireless_pins.custom'),
    },
  ];
  const customPin = (
    field: 'wlOnPin' | 'wlDataPin' | 'wlCsPin' | 'wlClockPin',
    key: keyof WirelessChipPins
  ) => (
    <PinBox
      label={`devices.bluetooth_wireless_pins.${key}`}
      pin={pins[key]}
      valid={AllPinsNamed}
      dispatch={(pin) => update({ [field]: pin })}
    />
  );
  return (
    <Stack gap="xs" mt="xs">
      <Select
        label={t('devices.bluetooth_wireless_pins.label')}
        description={t('devices.bluetooth_wireless_pins.description')}
        allowDeselect={false}
        data={options}
        value={`${preset}`}
        onChange={(val) => {
          if (val == null) {
            return;
          }
          const wirelessPins = parseInt(val, 10) as proto.WirelessPins;
          // Start custom pins from the ones in use, so only the different ones need changing
          update(
            wirelessPins === proto.WirelessPins.WirelessPinsCustom
              ? {
                  wirelessPins,
                  wlOnPin: pins.on,
                  wlDataPin: pins.data,
                  wlCsPin: pins.cs,
                  wlClockPin: pins.clock,
                }
              : { wirelessPins }
          );
        }}
      />
      {preset === proto.WirelessPins.WirelessPinsCustom && (
        <SimpleGrid cols={2}>
          {customPin('wlOnPin', 'on')}
          {customPin('wlDataPin', 'data')}
          {customPin('wlCsPin', 'cs')}
          {customPin('wlClockPin', 'clock')}
        </SimpleGrid>
      )}
      {rp2350b && preset === proto.WirelessPins.WirelessPinsPicoW && (
        <Text size="sm" c="yellow">
          {t('devices.bluetooth_wireless_pins.rp2350b_hint')}
        </Text>
      )}
      <Text size="xs" c="dimmed">
        {t('devices.bluetooth_wireless_pins.restart_note')}
      </Text>
    </Stack>
  );
}

function BluetoothDevice({ id }: { id: string }) {
  const { t } = useTranslation();
  const status = useConfigStore((state) => state.deviceStatus[id]);
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const bluetoothStates = useConfigStore((state) => state.bluetoothStates);
  const removeBluetoothPairing = useConfigStore((state) => state.removeBluetoothPairing);
  const forgetBluetoothHosts = useConfigStore((state) => state.forgetBluetoothHosts);
  const [forgetHostsOpened, { open: openForgetHosts, close: closeForgetHosts }] =
    useDisclosure(false);
  const scanningBluetooth = useConfigStore((state) => state.scanningBluetooth);
  const scanBluetooth = useConfigStore((state) => state.scanBluetooth);
  const updateDevice = useConfigStore((state) => state.updateDevice);
  const device = status.device;
  if (!device.bt) {
    throw new Error('device null!');
  }
  const bt = device.bt;
  const hasConnectedDevices = status.btDevices && Object.values(status.btDevices).length > 0;
  return (
    <DeviceCard
      connected={status.connected}
      title="devices.bt"
      image="covers/devices/bluetooth.svg"
      deleteDevice={() => deleteDevice(id)}
      connectedLabel="devices.bluetooth_adapter_connected"
      disconnectedLabel="devices.bluetooth_adapter_disconnected"
      extraBadge={
        status.connected && status.hostConnected !== undefined ? (
          <Badge size="md" color={status.hostConnected ? 'green' : 'gray'}>
            {t(
              status.hostConnected
                ? 'devices.bluetooth_host_connected'
                : 'devices.bluetooth_host_disconnected'
            )}
          </Badge>
        ) : null
      }
    >
      <PinBox
        label="devices.bluetooth_sync_pin"
        pin={bt.syncPin ?? -1}
        optional
        valid={AllPinsNamed}
        dispatch={(syncPin) =>
          updateDevice({ deviceid: parseInt(id, 10), bt: { ...bt, syncPin } }, id)
        }
      />
      <WirelessPinsSettings
        bt={bt}
        update={(changes) =>
          updateDevice({ deviceid: parseInt(id, 10), bt: { ...bt, ...changes } }, id)
        }
      />
      <NumberInput
        mt="xs"
        mb="md"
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
      <Switch
        mb="md"
        label={t('devices.bluetooth_config_only.label')}
        description={t('devices.bluetooth_config_only.description')}
        checked={!bt.disableConfigOnly}
        onChange={(event) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              bt: { ...bt, disableConfigOnly: !event.currentTarget.checked },
            },
            id
          )
        }
      />
      <Switch
        mb="md"
        label={t('devices.bluetooth_only_while_host_awake.label')}
        description={t('devices.bluetooth_only_while_host_awake.description')}
        checked={!!bt.onlyWhileHostAwake}
        onChange={(event) =>
          updateDevice(
            {
              deviceid: parseInt(id, 10),
              bt: { ...bt, onlyWhileHostAwake: event.currentTarget.checked },
            },
            id
          )
        }
      />
      <Group justify="space-between" mb="md" wrap="nowrap">
        <Text size="sm" c="dimmed">
          {t('devices.bluetooth_forget_hosts.description')}
        </Text>
        <Button
          size="xs"
          variant="light"
          color="red"
          style={{ flexShrink: 0 }}
          onClick={openForgetHosts}
        >
          {t('devices.bluetooth_forget_hosts.button')}
        </Button>
      </Group>
      <Modal
        opened={forgetHostsOpened}
        onClose={closeForgetHosts}
        title={t('devices.bluetooth_forget_hosts.title')}
        centered
      >
        <Text size="sm">{t('devices.bluetooth_forget_hosts.confirm_desc')}</Text>
        <Group justify="flex-end" mt="md">
          <Button
            color="red"
            onClick={() => {
              forgetBluetoothHosts();
              closeForgetHosts();
            }}
          >
            {t('devices.bluetooth_forget_hosts.confirm')}
          </Button>
          <Button variant="default" onClick={closeForgetHosts}>
            {t('common.cancel')}
          </Button>
        </Group>
      </Modal>
      {hasConnectedDevices && (
        <>
          <Divider my="md" />
          <Title order={5} mb="xs">
            {t('devices.connected_devices', 'Connected Devices')}
          </Title>
          <Table mb="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('devices.bluetooth_device_name')}</Table.Th>
                <Table.Th>{t('devices.bluetooth_device_type')}</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {Object.values(status.btDevices).map((x) => (
                <Table.Tr key={x.sourceId ?? x.id}>
                  <Table.Td>{x.name || '-'}</Table.Td>
                  <Table.Td>
                    {x.subtype === proto.SubType.Unknown ? (
                      // A Santroller reports its subtype once it answers the capabilities query
                      <Badge size="xs" variant="outline" color="gray">
                        {t('devices.bluetooth_detecting_type', 'Detecting…')}
                      </Badge>
                    ) : (
                      <Badge size="xs" variant="outline">
                        {t(`subType.${proto.SubType[x.subtype]}`, proto.SubType[x.subtype])}
                      </Badge>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <TurnOffControllerButton sourceId={x.sourceId} />
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </>
      )}

      <Divider my="md" />
      <Group justify="space-between" mb="xs">
        <Title order={5}>{t('devices.bluetooth_paired_devices')}</Title>
        <Button
          size="xs"
          leftSection={<IconBluetooth size={16} />}
          loading={scanningBluetooth}
          disabled={scanningBluetooth}
          onClick={scanBluetooth}
        >
          {scanningBluetooth ? t('devices.bluetooth_scanning') : t('devices.bluetooth_scan')}
        </Button>
      </Group>
      {bluetoothStates.length === 0 ? (
        <Text c="dimmed" size="sm">
          {t('devices.bluetooth_no_devices')}
        </Text>
      ) : (
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t('devices.bluetooth_device_name')}</Table.Th>
              <Table.Th>{t('devices.bluetooth_device_mac')}</Table.Th>
              <Table.Th>{t('devices.bluetooth_device_type')}</Table.Th>
              <Table.Th>{t('devices.bluetooth_device_mode')}</Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {bluetoothStates.map((state) => {
              const macStr = Array.from(state.macAddress || [])
                .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
                .join(':');
              // The console (or PC) the emulated Wiimote bonded with, not a controller
              const isWiimoteHost = state.id === WIIMOTE_HOST_PAIRING_ID;
              const ctrlType = isWiimoteHost
                ? t('devices.bluetooth_wiimote_host')
                : state.controllerType != null
                  ? t(
                      `BtControllerType.${proto.BtControllerType[state.controllerType]}`,
                      proto.BtControllerType[state.controllerType]
                    )
                  : t('BtControllerType.BtControllerTypeGeneric');
              const isSantroller =
                state.controllerType === proto.BtControllerType.BtControllerTypeSantroller;
              const subtype = normalizeSubType(state.subtype);
              // Unknown means it was paired before it reported one, it's picked up on the next connection
              const subTypeStr =
                isSantroller && subtype != null && subtype !== proto.SubType.Unknown
                  ? t(`subType.${proto.SubType[subtype]}`, proto.SubType[subtype])
                  : null;
              return (
                <Table.Tr key={state.id}>
                  <Table.Td>{state.name || '-'}</Table.Td>
                  <Table.Td>
                    <Text ff="monospace" size="xs">
                      {macStr}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Group gap="xs">
                      <span>{ctrlType}</span>
                      {subTypeStr && (
                        <Badge size="xs" variant="outline">
                          {subTypeStr}
                        </Badge>
                      )}
                    </Group>
                  </Table.Td>
                  <Table.Td>
                    <Badge size="xs" color={state.ble ? 'blue' : 'gray'}>
                      {state.ble
                        ? t('devices.bluetooth_mode_ble')
                        : t('devices.bluetooth_mode_classic')}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      onClick={() => removeBluetoothPairing(state.id)}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      )}
    </DeviceCard>
  );
}

export const deviceEditors: Record<DeviceKind, React.FunctionComponent<{ id: string }>> = {
  wii: WiiExtensionDevice,
  bhDrum: BandHeroDrumDevice,
  worldTourDrum: WorldTourDrumDevice,
  accelerometer: AccelerometerDevice,
  max1704x: Max1704XDevice,
  adcBattery: AdcBatteryDevice,
  xboxOneAuth: XboxOneAuthDevice,
  mpr121: MPR121Device,
  display: DisplayDevice,
  crazyGuitarNeck: CrazyGuitarNeckDevice,
  gh5Neck: GH5NeckDevice,
  djhTurntable: DJHeroTurntableDevice,
  midiSerial: MidiSerialDevice,
  infiniumFader: InfiniumFaderDevice,
  crkdNeck: CrkdNeckDevice,
  crkdDrum: CrkdDrumDevice,
  protarNeck: ProtarNeckDevice,
  usbHost: USBHostDevice,
  usbHubOutput: USBHubOutputDevice,
  multiplexer: MultiplexerDevice,
  psx: PSXDevice,
  snes: SNESDevice,
  joybus: JoybusDevice,
  wiiEmulation: WiiEmulationDevice,
  psxEmulation: PSXEmulationDevice,
  joybusEmulation: JoybusEmulationDevice,
  snesEmulation: SNESEmulationDevice,
  peripheral: PeripheralDevice,
  ads1115: ADS1115Device,
  debug: DebugDevice,
  ws2812: WS2812Device,
  apa102: APA102Device,
  stp16cpc: STP16CPCDevice,
  gpioLedGroup: GpioLedGroupDevice,
  singleInput: SingleInputDevice,
  drumKit: DrumKitDevice,
  bt: BluetoothDevice,
  vtechExpander: VTechExpanderDevice,
  encoder: EncoderDevice,
  matrix: MatrixDevice,
  switchNetwork: SwitchNetworkDevice,
  cycle: CycleDevice,
  toggle: ToggleDevice,
  dmx: DMXDevice,
  xbox360Rf: Xbox360RfDevice,
  powerManagement: PowerManagementDevice,
};
export function DevicesPage() {
  const { t } = useTranslation();
  const deviceStatus = useConfigStore((state) => state.deviceStatus);
  const existingTypes = useMemo(
    () => new Set(Object.values(deviceStatus).map((x) => x.type)),
    [deviceStatus]
  );
  // The ones on this pico, not on a secondary pico
  const mainChipTypes = useMemo(
    () =>
      new Set(
        Object.values(deviceStatus)
          .filter((x) => !x.parentId)
          .map((x) => x.type)
      ),
    [deviceStatus]
  );
  const availableDeviceKinds = useMemo(
    () => deviceKinds.filter((kind) => canAddDeviceKind(kind, existingTypes, mainChipTypes)),
    [existingTypes, mainChipTypes]
  );
  const [opened, { open, close }] = useDisclosure(false);
  const config = useConfigStore(
    useShallow(
      (state) =>
        Object.fromEntries(
          Object.values(state.deviceStatus)
            .filter((x) => x.type && !x.parentId)
            .map((x) => [x.id, x.type])
        ) as Record<string, DeviceKind>
    )
  );
  const deleteDevice = useConfigStore((state) => state.deleteDevice);
  const addDevice = useConfigStore((state) => state.addDevice);
  const [selection, setSelection] = useState<string[]>([]);
  const mounted = useMounted();
  if (!mounted) {
    return <Loader />;
  }
  // Devices deleted elsewhere drop out of the selection
  const deviceIds = Object.keys(config);
  const selected = selection.filter((id) => config[id]);
  const selectionContext = {
    isSelected: (id: string) => selected.includes(id),
    select: (id: string, on: boolean) =>
      setSelection(on ? [...selected, id] : selected.filter((other) => other !== id)),
  };

  const handleOpenAdd = open;
  return (
    <RequireDevice>
      <Modal
        opened={opened}
        onClose={close}
        title={t('add_device_dialog.title')}
        size="lg"
        centered
      >
        <AddDevicePicker
          kinds={availableDeviceKinds}
          onPick={(kind) => {
            addDevice(kind);
            close();
          }}
        />
      </Modal>
      <SelectionBar
        total={deviceIds.length}
        selected={selected.length}
        onSelectAll={(all) => setSelection(all ? deviceIds : [])}
        onDelete={() => {
          selected.forEach(deleteDevice);
          setSelection([]);
        }}
        deleteTitle={t('selection.devices.deleteTitle')}
        deleteDesc={t('selection.devices.deleteDesc', { count: selected.length })}
      />
      <IdSelectionContext.Provider value={selectionContext}>
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          {Object.entries(config).map(([id, type]) => {
            const DeviceEditor = deviceEditors[type];
            return (
              <DeviceContext.Provider value={id} key={id}>
                <DeviceEditor id={id} />
              </DeviceContext.Provider>
            );
          })}
        </SimpleGrid>
      </IdSelectionContext.Provider>
      <Affix position={{ bottom: 40, right: 40 }}>
        <Menu trigger="click-hover" shadow="md" width={150}>
          <Menu.Target>
            <ActionIcon color="blue" radius="xl" size={60}>
              <IconPlus stroke={1.5} size={30} />
            </ActionIcon>
          </Menu.Target>

          <Menu.Dropdown>
            <Menu.Item leftSection={<IconPlus size={14} />} onClick={handleOpenAdd}>
              {t('add_device_dialog.title')}
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </Affix>
    </RequireDevice>
  );
}
