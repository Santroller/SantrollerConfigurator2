import { useMemo, useState } from 'react';
import {
  IconAlertTriangle,
  IconArrowRight,
  IconCheck,
  IconDeviceFloppy,
  IconSitemap,
} from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  Paper,
  SegmentedControl,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideDeviceEditor } from '../components/GuideDeviceEditor';
import { GuideList } from '../components/GuideList';
import { StepWorkbench } from '../components/StepWorkbench';
import { GuideStepProps } from '../types';
import { gpPin, pinWithLabel } from '../wiringText';
import {
  ensureHubDevice,
  findHub,
  forcesNonHubMode,
  hasLocalUsbHost,
  hasPeripheralUsbHost,
  HUB_MODES,
  HUB_PORTS,
  hubProfiles,
  HubWiring,
  useHubPins,
  useHubWiring,
} from './usbHubSetup';

const P = 'guides.usb-hub.steps';

const pinText = (pin: number) => (pin >= 0 ? gpPin(pin) : '-');

function WiringPicker({
  wiring,
  onChange,
}: {
  wiring: HubWiring;
  onChange: (wiring: HubWiring) => void;
}) {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      fullWidth
      value={wiring}
      onChange={(value) => onChange(value as HubWiring)}
      data={[
        { value: 'native', label: t(`${P}.hub-wiring.methodNative`) },
        { value: 'cable', label: t(`${P}.hub-wiring.methodCable`) },
      ]}
    />
  );
}

// Step 1: what the hub does, where it's used, and what's needed
export function UsbHubIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${P}.hub-intro.intro`)}</Text>

      <Title order={4}>{t(`${P}.hub-intro.consolesTitle`)}</Title>
      <GuideList iconColor="blue" items={t(`${P}.hub-intro.consoles`, { returnObjects: true })} />

      <Title order={4}>{t('guides.common.suppliesTitle')}</Title>
      <GuideList iconColor="teal" items={t(`${P}.hub-intro.supplies`, { returnObjects: true })} />
    </Stack>
  );

  const workbenchContent = (
    <Stack gap="md">
      <Card withBorder radius="md" p="md" bg="var(--mantine-color-body)">
        <Stack gap="xs">
          <Text fw={700} size="sm">
            {t(`${P}.hub-intro.howTitle`)}
          </Text>
          <GuideList
            type="ordered"
            items={t(`${P}.hub-intro.how`, { returnObjects: true, ports: HUB_PORTS })}
          />
        </Stack>
      </Card>
      <Alert color="blue" variant="light" icon={<IconSitemap size={16} />}>
        <Text size="sm">{t(`${P}.hub-intro.authBody`)}</Text>
      </Alert>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${P}.hub-intro.title`)}
      badge={t(`${P}.hub-intro.badge`)}
      badgeColor="teal"
      description={t(`${P}.hub-intro.description`)}
      guideContent={guideContent}
      workbenchContent={workbenchContent}
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}

// Step 2: wiring, onto the Pico's own USB port or a cable of its own
export function UsbHubWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const connected = useConfigStore((state) => state.connected);
  const hub = useConfigStore(findHub);
  const localUsbHost = useConfigStore(hasLocalUsbHost);
  const [wiring, setWiring] = useHubWiring();
  const pins = useHubPins();
  const pullup = hub?.device.usbHubOutput?.pullupPin ?? -1;
  const pinValues = {
    dp: pinText(pins.dp),
    dm: pinText(pins.dm),
    pullup: pullup >= 0 ? gpPin(pullup) : pinWithLabel(36, '3V3 OUT'),
  };

  const guideContent = (
    <Stack gap="md">
      <WiringPicker wiring={wiring} onChange={setWiring} />
      <Text size="sm">{t(`${P}.hub-wiring.${wiring}Intro`)}</Text>
      <Title order={4}>{t('guides.common.wiringTitle')}</Title>
      <GuideList
        type="ordered"
        items={t(`${P}.hub-wiring.${wiring}Steps`, { returnObjects: true, ...pinValues })}
      />
      {wiring === 'cable' && (
        <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={16} />}>
          <Text size="sm">{t(`${P}.hub-wiring.cableModeWarning`)}</Text>
        </Alert>
      )}
    </Stack>
  );

  const workbenchContent = (
    <Stack gap="md">
      <Card withBorder radius="md" p="md" bg="var(--mantine-color-body)">
        <Stack gap="xs">
          <Text fw={700} size="sm">
            {t(`${P}.hub-wiring.driverTitle`)}
          </Text>
          <Text size="xs" c="dimmed">
            {t(`${P}.hub-wiring.driverDesc`)}
          </Text>
          {localUsbHost && (
            <Text size="xs" c="yellow">
              {t('usbHubOutput.usb_host_conflict')}
            </Text>
          )}
          {hub ? (
            <Badge color="teal" size="md" variant="filled" leftSection={<IconCheck size={14} />}>
              {t(`${P}.hub-wiring.driverAddedBadge`, pinValues)}
            </Badge>
          ) : (
            <Button
              size="sm"
              color="teal"
              leftSection={<IconSitemap size={16} />}
              onClick={() => ensureHubDevice(wiring)}
              disabled={!connected || localUsbHost}
            >
              {t(`${P}.hub-wiring.addDriverBtn`)}
            </Button>
          )}
        </Stack>
      </Card>
      {/* Its pins, which can be changed here once it's added, and the wiring follows them */}
      <GuideDeviceEditor kind="usbHubOutput" />
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${P}.hub-wiring.title`)}
      badge={t(`${P}.hub-wiring.badge`)}
      badgeColor="blue"
      description={t(`${P}.hub-wiring.description`)}
      guideContent={guideContent}
      workbenchContent={workbenchContent}
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      // Moving on adds the hub too, so it isn't missed by not pressing the button
      onNext={() => {
        if (connected && !hub && !localUsbHost) {
          ensureHubDevice(wiring);
        }
        props.onNext?.();
      }}
      onPrevious={props.onPrevious}
    />
  );
}

// Each USB profile and the port it goes on, with what keeps it from working
function HubPortsTable() {
  const { t } = useTranslation();
  const configProfiles = useConfigStore((state) => state.config.profiles);
  const profiles = useMemo(() => hubProfiles(configProfiles), [configProfiles]);
  const [wiring] = useHubWiring();
  if (!profiles.length) {
    return (
      <Text size="sm" c="yellow">
        {t(`${P}.hub-ports.noProfiles`)}
      </Text>
    );
  }
  return (
    <Table striped withTableBorder>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{t(`${P}.hub-ports.thPort`)}</Table.Th>
          <Table.Th>{t(`${P}.hub-ports.thProfile`)}</Table.Th>
          <Table.Th>{t(`${P}.hub-ports.thNote`)}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {profiles.map((profile, i) => {
          const subtype = proto.SubType[profile.subtype];
          const note =
            i >= HUB_PORTS
              ? t(`${P}.hub-ports.noteNoPort`, { ports: HUB_PORTS })
              : forcesNonHubMode(profile)
                ? t(`${P}.hub-ports.noteForcedElsewhere`, {
                    mode: t(`consoleMode.${proto.ConsoleMode[profile.forced!]}`),
                  })
                : wiring === 'cable' && profile.forced == null
                  ? t(`${P}.hub-ports.noteNeedsForcedMode`)
                  : '';
          return (
            <Table.Tr key={profile.index}>
              <Table.Td>{i < HUB_PORTS ? i + 1 : '-'}</Table.Td>
              <Table.Td>
                <Text size="sm">{profile.name}</Text>
                <Text size="xs" c="dimmed">
                  {t(`subType.${subtype}`, subtype)}
                </Text>
              </Table.Td>
              <Table.Td>
                <Text size="xs" c={note ? 'yellow' : 'teal'}>
                  {note || t(`${P}.hub-ports.noteOk`)}
                </Text>
              </Table.Td>
            </Table.Tr>
          );
        })}
      </Table.Tbody>
    </Table>
  );
}

// Step 3: the profiles on its ports, PS4 auth, and saving
export function UsbHubPortsStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const connected = useConfigStore((state) => state.connected);
  const commitConfig = useConfigStore((state) => state.commitConfig);
  const authReady = useConfigStore(hasPeripheralUsbHost);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const modes = HUB_MODES.map((mode) => t(`consoleMode.${proto.ConsoleMode[mode]}`)).join(', ');

  const handleSave = async () => {
    setSaving(true);
    try {
      await commitConfig();
      setSaved(true);
      setTimeout(() => setSaved(false), 4000);
    } catch {
      //
    } finally {
      setSaving(false);
    }
  };

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${P}.hub-ports.intro`, { ports: HUB_PORTS, modes })}</Text>
      <Title order={4}>{t(`${P}.hub-ports.authTitle`)}</Title>
      <Text size="sm">{t(`${P}.hub-ports.authBody`)}</Text>
      <Button
        size="xs"
        variant="light"
        component={Link}
        to="/guides/peripheral-pico"
        rightSection={<IconArrowRight size={14} />}
        style={{ alignSelf: 'flex-start' }}
      >
        {t(`${P}.hub-ports.peripheralGuideLink`)}
      </Button>
      <Title order={4}>{t(`${P}.hub-ports.consoleTitle`)}</Title>
      <GuideList type="ordered" items={t(`${P}.hub-ports.consoleSteps`, { returnObjects: true })} />
      <Title order={4}>{t(`${P}.hub-ports.troubleTitle`)}</Title>
      <GuideList iconColor="orange" items={t(`${P}.hub-ports.trouble`, { returnObjects: true })} />
    </Stack>
  );

  const workbenchContent = (
    <Stack gap="md">
      <Paper withBorder p="md" radius="md" bg="var(--mantine-color-body)">
        <Stack gap="xs">
          <Text size="xs" fw={600} c="dimmed">
            {t(`${P}.hub-ports.portsTitle`)}
          </Text>
          <HubPortsTable />
        </Stack>
      </Paper>
      <Paper withBorder p="md" radius="md" bg="var(--mantine-color-body)">
        <Stack gap="xs">
          <Text size="xs" fw={600} c="dimmed">
            {t(`${P}.hub-ports.authStatusTitle`)}
          </Text>
          <Badge
            size="lg"
            variant="light"
            color={authReady ? 'teal' : 'gray'}
            tt="none"
            leftSection={authReady ? <IconCheck size={16} /> : <IconSitemap size={16} />}
          >
            {t(`${P}.hub-ports.${authReady ? 'authReady' : 'authMissing'}`)}
          </Badge>
        </Stack>
      </Paper>
      {/* The setup guide saves in a step of its own */}
      {!props.nested && (
        <Button
          size="md"
          color="teal"
          disabled={!connected}
          loading={saving}
          leftSection={<IconDeviceFloppy size={18} />}
          onClick={handleSave}
        >
          {saved ? t('guides.common.btnSaved') : t(`${P}.hub-ports.btnSave`)}
        </Button>
      )}
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${P}.hub-ports.title`)}
      badge={t(`${P}.hub-ports.badge`)}
      badgeColor="green"
      description={t(`${P}.hub-ports.description`)}
      guideContent={guideContent}
      workbenchContent={workbenchContent}
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}
