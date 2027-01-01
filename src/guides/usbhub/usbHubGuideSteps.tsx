import { useEffect } from 'react';
import { IconAlertTriangle, IconPlugConnected, IconUsb } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Badge, Box, Button, Group, List, Stack, Switch, Text, Title } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideList } from '../components/GuideList';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { PinTable } from '../components/PinTable';
import { SignalLabel } from '../components/SignalLabel';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { SaveAction } from '../finish/testStep';
import { useGuideChoice } from '../guideChoices';
import { PeripheralStatus, PeripheralWiringStep } from '../peripheral/peripheralGuideSteps';
import { findPeripheral, usePeripheralBootPins } from '../peripheral/peripheralSetup';
import { GuideStepProps } from '../types';
import { UsbPortWires } from '../usb/UsbPortWires';
import { gpPin, pinWithLabel } from '../wiringText';
import { UsbHubDiagram } from './UsbHubDiagram';
import {
  ensureHubDevice,
  ensurePeripheralUsbHost,
  findPeripheralUsbHost,
  findWiredHub,
  hasLocalUsbHost,
  hasPeripheralUsbHost,
  HOST_CHOICE,
  HUB_PORTS,
  HubHostChoice,
  hubPins,
  pickSecondaryUsbHostPin,
  useHubPins,
  useHubWiring,
} from './usbHubSetup';

const P = 'guides.usb-hub.steps';

const pinText = (pin: number) => (pin >= 0 ? gpPin(pin) : '-');

/** Whether the guide sets up a USB host on a secondary Pico. Unless it's been picked, it's on when
 *  there's already a USB host on one. */
export function useHubHostChoice(): [HubHostChoice, (value: HubHostChoice) => void] {
  const existing = useConfigStore(hasPeripheralUsbHost);
  const [choice, setChoice, made] = useGuideChoice<HubHostChoice>(
    HOST_CHOICE,
    existing ? 'yes' : 'no'
  );
  // Saved straight away, as the steps it adds are picked from what's saved
  useEffect(() => {
    if (!made && existing) {
      setChoice('yes');
    }
  }, [made, existing]);
  return [choice, setChoice];
}

// What the hub is for and which consoles it's for, so anyone who doesn't need it can stop here, and
// whether a secondary Pico is part of the build, which adds its own sections
export function HubHeader() {
  const { t } = useTranslation();
  const S = `${P}.hub-intro`;
  const [host, setHost] = useHubHostChoice();
  return (
    <Stack gap="md" mb="md" maw={900}>
      <Text size="sm">{t(`${S}.intro`, { ports: HUB_PORTS })}</Text>
      <PinTable
        headings={[t(`${S}.thConsole`), t(`${S}.thNeeded`)]}
        rows={(['hub', 'ps5', 'xbox', 'pc'] as const).map((key) => ({
          key,
          cells: [t(`${S}.consoles.${key}.name`), t(`${S}.consoles.${key}.needed`)],
        }))}
      />
      <Switch
        label={t(`${S}.hostLabel`)}
        description={t(`${S}.hostHelp`)}
        checked={host === 'yes'}
        onChange={(event) => setHost(event.currentTarget.checked ? 'yes' : 'no')}
      />
    </Stack>
  );
}

// What's needed, and how it fits together
export function UsbHubIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.hub-intro`;
  const [host] = useHubHostChoice();
  const list = (key: string) => t(`${S}.${key}`, { returnObjects: true }) as string[];
  const supplies = [...list('supplies'), ...(host === 'yes' ? list('suppliesHost') : [])];

  const guideContent = (
    <Stack gap="md">
      <GuideList iconColor="teal" items={supplies} />
      <Box maw={560}>
        <UsbHubDiagram withHost={host === 'yes'} />
      </Box>
      <MoreDetail>
        <Text size="sm">{t(`${S}.detailStart`)}</Text>
        <Text size="sm">{t(`${S}.detailPio`)}</Text>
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

// Wiring, onto the Pico's own USB port or a cable of its own
export function UsbHubWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.hub-wiring`;
  const hub = useConfigStore(findWiredHub);
  const localUsbHost = useConfigStore(hasLocalUsbHost);
  const [wiring, setWiring] = useHubWiring();
  const pins = useHubPins();
  const pullup = hub?.device.usbHubOutput?.pullupPin ?? -1;
  const dp = pinText(pins.dp);
  const dm = pinText(pins.dm);

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        {wiring === 'native' ? (
          <List.Item>
            {t(`${S}.stepNative`)}
            <Box my={6}>
              <PinTable
                headings={[
                  t('guides.common.thSignal'),
                  t('guides.common.thPicoPin'),
                  t(`${S}.thPad`),
                ]}
                rows={[
                  { key: 'dp', cells: ['D+', dp, 'TP3'] },
                  { key: 'dm', cells: ['D-', dm, 'TP2'] },
                ]}
              />
            </Box>
          </List.Item>
        ) : (
          <>
            <List.Item>
              {t(`${S}.stepCable`)}
              <Stack gap="sm" my={6}>
                <WireTable
                  heading={t('guides.usb-host.steps.usb-wiring.thWire')}
                  rows={(
                    [
                      ['red', pinWithLabel(40, 'VBUS')],
                      ['black', pinWithLabel(38, 'GND')],
                      ['green', dp],
                      ['white', dm],
                    ] as const
                  ).map(([colour, pin]) => ({
                    key: colour,
                    wire: (
                      <SignalLabel colour={colour}>
                        {t(`guides.usb-host.steps.usb-wiring.wires.${colour}`)}
                      </SignalLabel>
                    ),
                    pin,
                  }))}
                />
                <Alert color="red" variant="light" icon={<IconAlertTriangle size={16} />}>
                  {t(`${S}.cablePowerWarning`)}
                </Alert>
              </Stack>
            </List.Item>
            <List.Item>
              {t(`${S}.stepPullup`, {
                pullup: pullup >= 0 ? gpPin(pullup) : pinWithLabel(36, '3V3 OUT'),
              })}
            </List.Item>
          </>
        )}
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            kind="usbHubOutput"
            showFound={false}
            label={t(`${S}.addDriverBtn`)}
            activeLabel={t(`${S}.driverAddedBadge`, { dp, dm })}
            active={!!hub}
            onEnable={() => ensureHubDevice(wiring)}
            disabled={localUsbHost}
          />
          <LiveOnly>
            {localUsbHost && (
              <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={16} />}>
                {t('usbHubOutput.usb_host_conflict')}
              </Alert>
            )}
          </LiveOnly>
        </List.Item>
        {wiring === 'cable' && <List.Item>{t(`${S}.stepMode`)}</List.Item>}
      </LiveSteps>
      {/* Nearly everyone can use the pads, so the other way is only there for those who can't */}
      <Group gap="sm" data-guide-choice>
        <Text size="sm">{t(`${S}.${wiring}Other`)}</Text>
        <Button
          size="xs"
          variant="light"
          onClick={() => setWiring(wiring === 'native' ? 'cable' : 'native')}
        >
          {t(`${S}.${wiring}Switch`)}
        </Button>
      </Group>
      <MoreDetail>
        <Text size="sm">{t(`${S}.${wiring}Detail`)}</Text>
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

// The secondary Pico's wiring, powered over VBUS so its USB socket gets the console's full 5V
export function UsbHubPeripheralWiringStep(props: GuideStepProps) {
  return <PeripheralWiringStep {...props} power="vbus" />;
}

// With a USB host picked, after the secondary Pico's own steps: the USB host on it, for controllers,
// receivers and PS4 auth
export function UsbHubHostStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.hub-usb-host`;
  const peripheral = useConfigStore(findPeripheral);
  const usbHost = useConfigStore(findPeripheralUsbHost);
  const active = (usbHost?.device.usbHost?.firstPin ?? -1) >= 0;
  const boot = usePeripheralBootPins((state) => state.pins);
  const preview = useConfigStore((state) =>
    pickSecondaryUsbHostPin(state, peripheral?.id ?? '', boot)
  );
  const pins = hubPins(active ? usbHost!.device.usbHost : { firstPin: preview, dmFirst: false });
  const pinValues = { dp: pinText(pins.dp), dm: pinText(pins.dm) };
  const plugged = Object.keys(usbHost?.usbDevices ?? {}).length;
  const add = () => peripheral && ensurePeripheralUsbHost(peripheral.id, boot);

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepWires`)}
          <UsbPortWires
            {...pinValues}
            pinHeading={t('guides.peripheral-pico.steps.periph-wiring.thSecondary')}
          />
        </List.Item>
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            kind="usbHost"
            parentId={peripheral?.id}
            showFound={false}
            label={t(`${S}.addDriverBtn`)}
            activeLabel={t(`${S}.driverAddedBadge`, pinValues)}
            active={active}
            onEnable={add}
            disabled={!peripheral}
          />
          <LiveOnly>
            {!peripheral && (
              <Text size="sm" c="dimmed">
                {t(`${S}.noPeripheral`)}
              </Text>
            )}
          </LiveOnly>
        </List.Item>
        <List.Item>
          {t(`${S}.stepCheck`)}
          <LiveOnly>
            <Stack gap="xs" align="flex-start">
              <SaveAction />
              <PeripheralStatus />
              {active && (
                <Badge
                  size="lg"
                  variant="light"
                  color={plugged ? 'teal' : 'yellow'}
                  tt="none"
                  leftSection={plugged ? <IconPlugConnected size={16} /> : <IconUsb size={16} />}
                >
                  {plugged ? t(`${S}.sourcePlugged`, { count: plugged }) : t(`${S}.sourceWaiting`)}
                </Badge>
              )}
            </Stack>
          </LiveOnly>
        </List.Item>
      </LiveSteps>
      <Title order={4}>{t(`${S}.usesTitle`)}</Title>
      <GuideList items={t(`${S}.uses`, { returnObjects: true })} />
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

// Saving, then trying it on a console
export function UsbHubTestStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.hub-test`;
  const [host] = useHubHostChoice();
  const trouble = t(`${S}.trouble`, { returnObjects: true }) as string[];

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepSave`)}
          <Box my={6}>
            <SaveAction />
          </Box>
        </List.Item>
        {host === 'yes' && <List.Item>{t(`${S}.stepAuth`)}</List.Item>}
        <List.Item>{t(`${S}.stepPlug`)}</List.Item>
        <List.Item>{t(`${S}.stepPress`)}</List.Item>
      </LiveSteps>
      <Title order={4}>{t(`${S}.troubleTitle`)}</Title>
      <GuideList
        iconColor="orange"
        items={[...trouble, t(`${S}.${host === 'yes' ? 'troubleAuth' : 'troubleNoAuth'}`)]}
      />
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
