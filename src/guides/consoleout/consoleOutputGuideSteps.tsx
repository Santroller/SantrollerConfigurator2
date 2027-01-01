import {
  IconAlertTriangle,
  IconDeviceGamepad2,
  IconPlugConnected,
  IconX,
} from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { Alert, Badge, Box, List, Stack, Text, Title } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideChoice } from '../components/GuideChoice';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import { DriverSettings, LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { PinTable } from '../components/PinTable';
import { SignalLabel } from '../components/SignalLabel';
import { StepWorkbench } from '../components/StepWorkbench';
import { SaveAction } from '../finish/testStep';
import { useGuideChoices } from '../guideChoices';
import { findDeviceStatus, findDriver } from '../guideConfig';
import { GuideStepProps } from '../types';
import { USB_HOST_DRIVER } from '../usb/usbHostUtils';
import { UsbPortWires } from '../usb/UsbPortWires';
import { IMAGE_ALT, pinNum, pinWithLabel, WireColour } from '../wiringText';
import {
  CONSOLE_CHOICES,
  consoleChoice,
  consoleOutputConflicts,
  consoleOutputPins,
  consoleOutputTriggered,
  consoleSubtype,
  ConsoleTarget,
  consoleUsbHostPins,
  findConsoleOutput,
  isConsoleOutputConfigured,
  picoPinLabel,
  setupConsoleOutput,
} from './consoleOutputSetup';

const K = 'guides.console-output.steps';

/** The console, USB host and power choices, shared between every part of the guide */
function useConsoleChoice() {
  const choices = useGuideChoices((state) => state.choices);
  return useConfigStore(useShallow((state) => consoleChoice(state, choices)));
}

function ConsoleChoice() {
  const { t } = useTranslation();
  const S = `${K}.console-intro`;
  const { target, usbHost, power } = useConsoleChoice();
  const setChoice = useGuideChoices((state) => state.setChoice);
  return (
    <Stack gap="sm">
      <GuideChoice
        label={t(`${S}.consoleSelectLabel`)}
        value={target}
        onChange={(value) => setChoice(CONSOLE_CHOICES.target, value)}
        options={[
          { label: t(`${S}.consoleWii`), value: 'wii' },
          { label: t(`${S}.consolePs2`), value: 'ps2' },
        ]}
      />
      <GuideChoice
        label={t(`${S}.usbSelectLabel`)}
        value={usbHost ? 'yes' : 'no'}
        onChange={(value) => setChoice(CONSOLE_CHOICES.usbHost, value)}
        options={[
          { label: t(`${S}.usbNo`), value: 'no' },
          { label: t(`${S}.usbYes`), value: 'yes' },
        ]}
      />
      <GuideChoice
        label={t(`${S}.powerSelectLabel`)}
        value={power}
        onChange={(value) => setChoice(CONSOLE_CHOICES.power, value)}
        options={[
          { label: t(`${S}.powerConsole`), value: 'console' },
          { label: t(`${S}.powerUsb`), value: 'usb' },
        ]}
      />
    </Stack>
  );
}

// The choices for the whole guide, above its sections
export function ConsoleChoiceHeader() {
  return (
    <Box mb="md">
      <ConsoleChoice />
    </Box>
  );
}

/** The controller type the console will see for the active profile */
function ConsoleType({ target }: { target: ConsoleTarget }) {
  const { t } = useTranslation();
  const S = `${K}.console-intro`;
  const deviceToEmulate = useConfigStore(
    (state) => state.config.profiles?.[state.currentProfile]?.opts?.deviceToEmulate
  );
  const subtype = consoleSubtype(target, deviceToEmulate);
  const profileType = t(`subType.${proto.SubType[deviceToEmulate ?? proto.SubType.Gamepad]}`);
  const typeLabel =
    subtype === null
      ? '-'
      : target === 'wii' && subtype === proto.SubType.Gamepad
        ? t(`${S}.classicController`)
        : t(`subType.${proto.SubType[subtype]}`);
  return (
    <LiveOnly>
      {subtype === null ? (
        <Alert
          color="red"
          icon={<IconAlertTriangle size={16} />}
          title={t(`${S}.ps2UnsupportedTitle`)}
        >
          {t(`${S}.ps2UnsupportedText`, { type: profileType })}
        </Alert>
      ) : (
        <Badge
          size="lg"
          variant="light"
          color="teal"
          tt="none"
          leftSection={<IconDeviceGamepad2 size={16} />}
        >
          {t(`${S}.profileSees`, {
            console: t(target === 'wii' ? `${S}.consoleNameWii` : `${S}.consoleNamePs2`),
            type: typeLabel,
          })}
        </Badge>
      )}
    </LiveOnly>
  );
}

function PlugImage({ target }: { target: ConsoleTarget }) {
  const { t } = useTranslation();
  const wii = target === 'wii';
  return (
    <Box maw={wii ? 360 : 560}>
      <GuidePhoto
        src={wii ? '/guides/consoleout/wii-ext-plug-pinout.jpg' : '/guides/ps2/ps2-pinout.png'}
        alt={t(`${IMAGE_ALT}.${wii ? 'wiiExtPlugPinout' : 'ps2PlugPinout'}`)}
        caption={t(`${K}.console-wiring.${wii ? 'plugCaptionWii' : 'plugCaptionPs2'}`)}
      />
    </Box>
  );
}

/** Powered from USB, the console's supply lines must stay off the Pico */
function UsbPowerWarning({ target }: { target: ConsoleTarget }) {
  const { t } = useTranslation();
  return (
    <Alert
      color="red"
      icon={<IconAlertTriangle size={16} />}
      title={t(`${K}.console-intro.usbPowerWarningTitle`)}
    >
      {t(
        target === 'wii'
          ? `${K}.console-intro.usbPowerWarningWii`
          : `${K}.console-intro.usbPowerWarningPs2`
      )}
    </Alert>
  );
}

// Overview, console choice & supplies
export function ConsoleOutputIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${K}.console-intro`;
  const { target, usbHost, power } = useConsoleChoice();
  const list = (key: string) => t(`${S}.${key}`, { returnObjects: true }) as string[];
  const supplies = [
    ...list(target === 'wii' ? 'suppliesWii' : 'suppliesPs2'),
    ...list(power === 'console' ? 'suppliesConsolePower' : 'suppliesUsbPower'),
    ...(usbHost ? list('suppliesUsb') : []),
    // From USB the Pico's own 5V already feeds the socket, so only console power needs boosting
    ...(usbHost && power === 'console' ? list('suppliesBoost') : []),
  ];

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>

      <Title order={4}>{t(`${S}.profileTitle`)}</Title>
      <ConsoleType target={target} />
      <Text size="sm">{t(target === 'wii' ? `${S}.wiiTypesHint` : `${S}.ps2TypesHint`)}</Text>

      <Title order={4}>{t('guides.common.suppliesTitle')}</Title>
      <GuideList iconColor="grape" items={supplies} />

      <MoreDetail>
        <Text size="sm">{t(target === 'wii' ? `${S}.howWii` : `${S}.howPs2`)}</Text>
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

// Wiring & setup
export function ConsoleOutputWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${K}.console-wiring`;
  const { target, usbHost, power } = useConsoleChoice();
  const device = useConfigStore((state) => findConsoleOutput(state, target));
  const usbHostDevice = useConfigStore((state) => findDriver(state, USB_HOST_DRIVER));
  const configured = useConfigStore((state) => isConsoleOutputConfigured(state, target, usbHost));
  const pins = useConfigStore(useShallow((state) => consoleOutputPins(state, target)));
  const usbPins = useConfigStore(useShallow((state) => consoleUsbHostPins(state, target)));
  const conflicts = useConfigStore(useShallow((state) => consoleOutputConflicts(state, target)));

  const labels = Object.fromEntries(
    Object.entries(pins).map(([key, pin]) => [key, picoPinLabel(pin)])
  );
  const blocked = conflicts.length > 0 || (usbHost && !usbPins);

  const gnd = pinWithLabel(38, 'GND');
  const row = (key: string, plug: string, signal: string, to: string, colour?: WireColour) => ({
    key,
    cells: [plug, <SignalLabel colour={colour}>{signal}</SignalLabel>, to],
  });
  const signals =
    target === 'wii'
      ? [
          row('sda', 'SDA', t(`${S}.sigData`), labels.sda),
          row('scl', 'SCL', t(`${S}.sigClock`), labels.scl),
          row('gnd', 'GND', t(`${S}.sigGround`), gnd),
        ]
      : [
          row('data', pinNum(1), t(`${S}.sigData`), labels.data, 'brown'),
          row('command', pinNum(2), t(`${S}.sigCommand`), labels.command, 'orange'),
          row('rumble', pinNum(3), t(`${S}.sigRumble`), t(`${S}.notConnected`)),
          row('gnd', pinNum(4), t(`${S}.sigGround`), gnd, 'black'),
          row('attention', pinNum(6), t(`${S}.sigAttention`), labels.attention, 'yellow'),
          row('clock', pinNum(7), t(`${S}.sigClock`), labels.clock, 'blue'),
          row('acknowledge', pinNum(9), t(`${S}.sigAcknowledge`), labels.acknowledge, 'green'),
        ];

  // The console's 3.3V, which pin of the plug it's on
  const plugPower = target === 'wii' ? t(`${S}.plugPowerWii`) : t(`${S}.plugPowerPs2`);
  // With a USB socket it's boosted to 5V first
  const powerRows = usbHost
    ? [
        { key: 'in', cells: [plugPower, t(`${S}.boostIn`)] },
        { key: 'out', cells: [t(`${S}.boostOut`), t(`${S}.diodePlain`)] },
        { key: 'diode', cells: [t(`${S}.diodeStripe`), pinWithLabel(40, 'VBUS')] },
        { key: 'gnd', cells: [t(`${S}.boostGround`), gnd] },
      ]
    : [
        { key: 'in', cells: [plugPower, t(`${S}.diodePlain`)] },
        { key: 'diode', cells: [t(`${S}.diodeStripe`), pinWithLabel(39, 'VSYS')] },
      ];

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepSignals`)}
          <Stack gap="sm" my={6}>
            <PinTable
              headings={[
                t(`${S}.thPlugPin`),
                t('guides.common.thSignal'),
                t('guides.common.thPicoPin'),
              ]}
              rows={signals}
            />
            <PlugImage target={target} />
            <Alert
              color="red"
              icon={<IconAlertTriangle size={16} />}
              title={t(`${K}.console-intro.${target === 'ps2' ? 'rumbleTitle' : 'coloursTitle'}`)}
            >
              {t(`${K}.console-intro.${target === 'ps2' ? 'rumbleText' : 'coloursText'}`)}
            </Alert>
            {target === 'ps2' && <Text size="sm">{t(`${S}.ps2ColoursNote`)}</Text>}
          </Stack>
        </List.Item>
        {target === 'wii' && <List.Item>{t(`${S}.stepDetect`)}</List.Item>}
        {power === 'usb' ? (
          <List.Item>
            {t(`${S}.stepUsbPower`)}
            <Box my={6}>
              <UsbPowerWarning target={target} />
            </Box>
          </List.Item>
        ) : (
          <>
            {usbHost && <List.Item>{t(`${S}.stepBoost`)}</List.Item>}
            <List.Item>
              {t(`${S}.stepPower`)}
              <Stack gap="sm" my={6}>
                <PinTable headings={[t(`${S}.thFrom`), t(`${S}.thTo`)]} rows={powerRows} />
                <Alert
                  color="orange"
                  icon={<IconAlertTriangle size={16} />}
                  title={t(`${K}.console-intro.diodeTitle`)}
                >
                  {t(`${K}.console-intro.diodeText`)}
                </Alert>
              </Stack>
            </List.Item>
          </>
        )}
        {usbHost && (
          <List.Item>
            {t(`${S}.stepUsb`)}
            {usbPins ? (
              <UsbPortWires dp={picoPinLabel(usbPins.dp)} dm={picoPinLabel(usbPins.dm)} />
            ) : (
              <Alert color="orange" my={6} icon={<IconAlertTriangle size={16} />}>
                {t(`${S}.usbNoPins`)}
              </Alert>
            )}
          </List.Item>
        )}
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            label={t(device ? `${S}.finishBtn` : `${S}.setupBtn`)}
            activeLabel={t(`${S}.configuredBadge`)}
            active={configured}
            onEnable={() => setupConsoleOutput(target, usbHost)}
            disabled={blocked}
          />
          <LiveOnly>
            <Stack gap="xs">
              {conflicts.length > 0 && (
                <Alert
                  color="orange"
                  icon={<IconAlertTriangle size={16} />}
                  title={t(`${S}.conflictTitle`)}
                >
                  {t(`${S}.conflictText`, {
                    pins: conflicts.map((pin) => `GP${pin}`).join(', '),
                  })}
                </Alert>
              )}
              {device && (
                <DriverSettings kind={target === 'wii' ? 'wiiEmulation' : 'psxEmulation'} />
              )}
              {usbHost && usbHostDevice && <DriverSettings kind="usbHost" />}
            </Stack>
          </LiveOnly>
        </List.Item>
      </LiveSteps>

      <MoreDetail>
        <Text size="sm">{t(target === 'wii' ? `${S}.detailWii` : `${S}.detailPs2`)}</Text>
        {usbHost && <Text size="sm">{t(`${S}.detailUsb`)}</Text>}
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

function ConsoleStatus({ target, usbHost }: { target: ConsoleTarget; usbHost: boolean }) {
  const { t } = useTranslation();
  const S = `${K}.console-test`;
  const configured = useConfigStore((state) => isConsoleOutputConfigured(state, target, usbHost));
  const talking = useConfigStore((state) => consoleOutputTriggered(state, target));
  const usbCount = useConfigStore(
    (state) => Object.keys(findDeviceStatus(state, 'usbHost')?.usbDevices ?? {}).length
  );
  if (!configured) {
    return (
      <Stack gap="xs" align="flex-start">
        <Badge size="lg" tt="none" color="gray" variant="light" leftSection={<IconX size={16} />}>
          {t(`${S}.notConfiguredBadge`)}
        </Badge>
        <Text size="sm" c="dimmed">
          {t(`${S}.notConfiguredPrompt`)}
        </Text>
      </Stack>
    );
  }
  return (
    <Stack gap="xs" align="flex-start">
      <Badge
        size="lg"
        tt="none"
        color={talking ? 'teal' : 'yellow'}
        variant="light"
        leftSection={talking ? <IconPlugConnected size={16} /> : <IconDeviceGamepad2 size={16} />}
      >
        {t(talking ? `${S}.detectedBadge` : `${S}.waitingBadge`)}
      </Badge>
      {usbHost && (
        <Text size="sm" c={usbCount > 0 ? 'teal' : 'dimmed'}>
          {usbCount > 0 ? t(`${S}.usbDetected`, { count: usbCount }) : t(`${S}.usbNone`)}
        </Text>
      )}
    </Stack>
  );
}

// Save & play
export function ConsoleOutputTestStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${K}.console-test`;
  const { target, usbHost } = useConsoleChoice();

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepSave`)}
          <Box my={6}>
            <SaveAction />
          </Box>
        </List.Item>
        {usbHost && <List.Item>{t(`${S}.stepUsb`)}</List.Item>}
        <List.Item>
          {t(target === 'wii' ? `${S}.stepPlugWii` : `${S}.stepPlugPs2`)}
          <LiveOnly>
            <ConsoleStatus target={target} usbHost={usbHost} />
          </LiveOnly>
        </List.Item>
        <List.Item>
          {t(`${S}.stepType`)}
          <ConsoleType target={target} />
        </List.Item>
      </LiveSteps>
      <MoreDetail>
        <Text size="sm">{t(`${S}.liveHint`)}</Text>
        {target === 'ps2' && <Text size="sm">{t(`${S}.detailPs2`)}</Text>}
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
