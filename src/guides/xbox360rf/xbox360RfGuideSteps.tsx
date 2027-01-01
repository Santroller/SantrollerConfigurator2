import { IconAlertTriangle, IconRefresh, IconUsb } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';
import { Alert, Badge, Box, Button, List, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideChoice } from '../components/GuideChoice';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import { DriverSettings, LiveDriver, LiveOnly, useGuideLive } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { PinTable } from '../components/PinTable';
import { SignalLabel } from '../components/SignalLabel';
import { StepWorkbench } from '../components/StepWorkbench';
import { findDeviceStatus, findDriver } from '../guideConfig';
import { GuideStepProps } from '../types';
import { USB_HOST_DRIVER, usbHostPins } from '../usb/usbHostUtils';
import {
  gpPin,
  pinNum,
  pinWithLabel,
  WireColour,
  wireColour,
  wireColours,
  WIRING,
} from '../wiringText';
import {
  addXbox360Rf,
  findWiredXbox360Rf,
  findXbox360RfDevice,
  getXbox360RfModel,
  rfAdded,
  setXbox360RfModel,
  Xbox360RfModel,
} from './xbox360RfUtils';

const P = 'guides.xbox360-rf.steps';

// The RF module's pins and the USB host port's: the drivers' own once they're added, which can be
// changed on the wiring step, or the ones they're added with
function useRfPins() {
  const rf = useConfigStore(findWiredXbox360Rf)?.device.xbox360Rf;
  const usb = usbHostPins(
    useConfigStore((state) => findDriver(state, USB_HOST_DRIVER))?.device.usbHost
  );
  const sync = rf?.syncPin ?? 6;
  return {
    data: gpPin(rf?.dataPin ?? 4),
    clock: gpPin(rf?.clockPin ?? 5),
    sync: gpPin(sync >= 0 ? sync : 6),
    dp: gpPin(usb.dp),
    dm: gpPin(usb.dm),
  };
}

const useRfAdded = () => useConfigStore(rfAdded);

// What's been picked before there's a module to set it on
const usePickedModel = create<{ model?: Xbox360RfModel }>(() => ({}));

// The module's own model once it's added, shared between every part of the guide
function useRfModel(): [Xbox360RfModel, (model: Xbox360RfModel) => void] {
  const picked = usePickedModel((state) => state.model);
  const model = useConfigStore((state) =>
    picked && !findXbox360RfDevice(state) ? picked : getXbox360RfModel(state)
  );
  return [
    model,
    (next) => {
      usePickedModel.setState({ model: next });
      setXbox360RfModel(next);
    },
  ];
}

function ModelPicker() {
  const { t } = useTranslation();
  const S = `${P}.rf-intro`;
  const [model, setModel] = useRfModel();
  return (
    <GuideChoice
      label={t(`${S}.modelSelectLabel`)}
      value={model}
      onChange={setModel}
      options={[
        { label: t(`${S}.modelFat`), value: 'fat' },
        { label: t(`${S}.modelSlim`), value: 'slim' },
      ]}
      hint={t(model === 'fat' ? `${S}.modelFatHint` : `${S}.modelSlimHint`)}
    />
  );
}

// The model picked for the whole guide, above its sections
export function ModelHeader() {
  return (
    <Box mb="md">
      <ModelPicker />
    </Box>
  );
}

function ModulePhoto({ model }: { model: Xbox360RfModel }) {
  const { t } = useTranslation();
  const fat = model === 'fat';
  return (
    <GuidePhoto
      src={fat ? '/guides/xbox360rf/fat-pinout.jpg' : '/guides/xbox360rf/slim-scheme.jpg'}
      alt={t(`guides.common.imageAlt.${fat ? 'rfFatPinout' : 'rfSlimScheme'}`)}
      caption={t(`${P}.rf-intro.${fat ? 'fatPreviewCaption' : 'slimPreviewCaption'}`)}
    />
  );
}

// Model Selection & Supplies Overview
export function Xbox360RfIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.rf-intro`;
  const [model] = useRfModel();

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <Box maw={560}>
        <ModulePhoto model={model} />
      </Box>

      <Title order={4}>{t('guides.common.suppliesTitle')}</Title>
      <GuideList iconColor="green" items={t(`${S}.supplies`, { returnObjects: true })} />

      <MoreDetail>
        <Text size="sm">{t(`${S}.detailUsb`)}</Text>
        <Text size="sm">{t(`${S}.detailSerial`)}</Text>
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

// Where each of the module's pins goes
function ModulePins({ model }: { model: Xbox360RfModel }) {
  const { t } = useTranslation();
  const S = `${P}.rf-wiring`;
  const pins = useRfPins();
  const power = pinWithLabel(36, '3V3 OUT');
  const gnd = pinWithLabel(38, 'GND');
  const optionalSync = t(`${S}.optionalPin`, { pin: pins.sync });
  const serialData = t(`${WIRING}.serialData`);
  const serialClock = t(`${WIRING}.serialClock`);
  const syncButton = t(`${S}.syncButton`);

  if (model === 'fat') {
    const row = (pin: string, pad: string, colour: WireColour, signal: string, to: string) => ({
      key: pin,
      cells: [pin, pad, <SignalLabel colour={colour}>{signal}</SignalLabel>, to],
    });
    const top = (n: number) => t(`${WIRING}.topPin`, { n });
    const bottom = (n: number) => t(`${WIRING}.bottomPin`, { n });
    return (
      <PinTable
        headings={[
          t(`${S}.thHeaderPin`),
          t(`${S}.thTestPoint`),
          t('guides.common.thSignal'),
          t('guides.common.thPicoPin'),
        ]}
        rows={[
          row(top(1), 'TP18', 'red', '3.3V', power),
          row(top(2), 'TP13', 'grey', 'USB D-', pins.dm),
          row(top(3), 'TP14', 'green', 'USB D+', pins.dp),
          row(`${top(4)} / ${bottom(4)}`, 'TP9 / TP10', 'black', 'GND', gnd),
          row(bottom(1), '-', 'grey', syncButton, optionalSync),
          row(bottom(2), 'TP16', 'yellow', serialData, pins.data),
          row(bottom(3), 'TP15', 'blue', serialClock, pins.clock),
        ]}
      />
    );
  }

  const row = (pin: string, colours: WireColour[], signal: string, to: string) => ({
    key: pin,
    cells: [
      pin,
      <SignalLabel colour={colours}>
        {colours.length > 1 ? wireColours(...colours) : wireColour(colours[0])}
      </SignalLabel>,
      signal,
      to,
    ],
  });
  return (
    <PinTable
      headings={[
        t(`${S}.thSlimPin`),
        t(`${S}.thColor`),
        t('guides.common.thSignal'),
        t('guides.common.thPicoPin'),
      ]}
      rows={[
        row(pinNum(2), ['pink'], serialData, pins.data),
        row(pinNum(3), ['cyan', 'blue'], serialClock, pins.clock),
        row(pinNum(5), ['grey', 'white'], 'USB D-', pins.dm),
        row(pinNum(6), ['green'], 'USB D+', pins.dp),
        row(pinNum(12), ['orange'], '3.3V', power),
        row(pinNum(13), ['yellow'], syncButton, pins.sync),
        row(t(`${S}.mountingPad`), ['black'], 'GND', gnd),
      ]}
    />
  );
}

// Turns on the module and the USB port its receiver uses
function RfDriver({ model }: { model: Xbox360RfModel }) {
  const { t } = useTranslation();
  const S = `${P}.rf-wiring`;
  const added = useRfAdded();
  return (
    <>
      <LiveDriver
        label={t(`${S}.enableBtn`)}
        activeLabel={t(`${S}.activeBadge`)}
        active={added}
        onEnable={() => addXbox360Rf(model)}
      />
      <LiveOnly>
        {added && (
          <Stack gap="xs">
            <DriverSettings kind="xbox360Rf" />
            <DriverSettings kind="usbHost" />
          </Stack>
        )}
      </LiveOnly>
    </>
  );
}

// Wiring, for whichever module was picked
export function Xbox360RfWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.rf-wiring`;
  const [model] = useRfModel();
  const fat = model === 'fat';

  const guideContent = (
    <Stack gap="md">
      <Alert color="red" icon={<IconAlertTriangle size={16} />} title={t(`${S}.voltageTitle`)}>
        {t(`${S}.voltageText`)}
      </Alert>
      <LiveSteps>
        <List.Item>
          {t(fat ? `${S}.stepFat` : `${S}.stepSlim`)}
          <Stack gap="sm" my={6}>
            <ModulePins model={model} />
            {fat ? (
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <ModulePhoto model={model} />
                <GuidePhoto
                  src="/guides/xbox360rf/fat-test-points.jpg"
                  alt={t('guides.common.imageAlt.rfFatTestPoints')}
                  caption={t(`${S}.testPointsCaption`)}
                />
              </SimpleGrid>
            ) : (
              <Box maw={560}>
                <ModulePhoto model={model} />
              </Box>
            )}
          </Stack>
        </List.Item>
        <List.Item>
          {t(`${S}.stepDriver`)}
          <RfDriver model={model} />
        </List.Item>
      </LiveSteps>
      <MoreDetail>
        <Text size="sm">{t(`${S}.detailUsb`)}</Text>
        <Text size="sm">{t(fat ? `${S}.detailSyncFat` : `${S}.detailSyncSlim`)}</Text>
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

// Syncing controllers to the module. Their profiles are made in the next step.
export function Xbox360RfSyncStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.rf-sync`;
  const live = useGuideLive();
  const added = useRfAdded();
  const scanBluetooth = useConfigStore((state) => state.scanBluetooth);
  const scanningBluetooth = useConfigStore((state) => state.scanningBluetooth);
  const [model] = useRfModel();

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        {/* Only when the wiring section was skipped */}
        {live && !added && (
          <List.Item>
            {t(`${P}.rf-wiring.stepDriver`)}
            <RfDriver model={model} />
          </List.Item>
        )}
        <List.Item>
          {t(`${S}.stepSync`)}
          <Box my={6}>
            <Button
              size="sm"
              leftSection={<IconRefresh size={16} />}
              loading={scanningBluetooth}
              disabled={!live || !added || scanningBluetooth}
              onClick={scanBluetooth}
            >
              {t('xbox360Rf.sync')}
            </Button>
          </Box>
        </List.Item>
        <List.Item>{t(`${S}.stepController`)}</List.Item>
        <List.Item>{t(`${S}.stepDone`)}</List.Item>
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

// Whether the module and its receiver are set up, and how many controllers are connected through it,
// shown alongside the test step
export function Xbox360RfCheck() {
  const { t } = useTranslation();
  const C = 'guides.xbox360-rf.check';
  const connected = useConfigStore((state) => state.connected);
  const rf = useConfigStore(findXbox360RfDevice);
  const usbHostStatus = useConfigStore((state) => findDeviceStatus(state, 'usbHost'));
  const count = Object.keys(usbHostStatus?.usbDevices ?? {}).length;
  const status = !connected
    ? t('guides.common.picoNotConnected')
    : !rf || !usbHostStatus
      ? t(`${C}.notAdded`)
      : count > 0
        ? t(`${C}.detected`, { count })
        : t(`${C}.waiting`);
  return (
    <Stack gap="xs">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <Badge
        size="lg"
        color={count > 0 ? 'teal' : rf ? 'yellow' : 'gray'}
        variant="light"
        leftSection={<IconUsb size={16} />}
        tt="none"
      >
        {status}
      </Badge>
      <Text size="xs" c="dimmed">
        {t(`${C}.prompt`)}
      </Text>
    </Stack>
  );
}
