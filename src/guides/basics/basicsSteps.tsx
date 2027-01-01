import {
  IconAdjustments,
  IconBook,
  IconBulb,
  IconDeviceFloppy,
  IconDeviceGamepad3,
  IconHistory,
  IconMoon,
  IconPiano,
  IconPlus,
  IconSettings,
  IconTag,
} from '@tabler/icons-react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import {
  Accordion,
  Alert,
  Anchor,
  Badge,
  Box,
  Button,
  Center,
  Divider,
  Group,
  Image,
  List,
  Paper,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { getProfileSlotLabel, getRuleSummaryParts } from '@/components/Inputs/inputRegistry';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { StepActions } from '../components/StepActions';
import { StepWorkbench } from '../components/StepWorkbench';

const strong = { strong: <strong /> };

// Short explanations, each a title and a body
function StepSections({ keys }: { keys: string[] }) {
  const { t } = useTranslation();
  return (
    <Stack gap="md">
      {keys.map((key) => (
        <div key={key}>
          <Title order={3} size="h5" mb={4}>
            {t(`gettingStarted.steps.${key}.title`)}
          </Title>
          <Text size="sm">
            <Trans i18nKey={`gettingStarted.steps.${key}.body`} components={strong} />
          </Text>
        </div>
      ))}
    </Stack>
  );
}

function GoodToKnow({ keys }: { keys: string[] }) {
  const { t } = useTranslation();
  return (
    <Accordion variant="separated" radius="md" multiple>
      {keys.map((key) => (
        <Accordion.Item key={key} value={key}>
          <Accordion.Control icon={<IconBulb size={16} />}>
            <Text size="sm" fw={600}>
              {t(`gettingStarted.goodToKnow.${key}.title`)}
            </Text>
          </Accordion.Control>
          <Accordion.Panel>
            <Text size="sm">
              <Trans i18nKey={`gettingStarted.goodToKnow.${key}.body`} components={strong} />
            </Text>
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion>
  );
}

const PROBLEMS = [
  'notFound',
  'linux',
  'newerFirmware',
  'notResponding',
  'profileInactive',
  'lostChanges',
] as const;

const LAYOUT_REGIONS = ['save', 'main', 'board', 'profiles', 'docs'] as const;

const PROFILE_SECTIONS = [
  { key: 'inputs', label: 'inputs.title' },
  { key: 'leds', label: 'leds.section_title' },
  { key: 'assignments', label: 'assignments.title' },
  { key: 'settings', label: 'main.settings' },
] as const;

// The example profile's rule, built the same way the profile editor builds them
const MOCK_USB_AUTO: proto.IProfileAssignmentInfo = {
  consoleType: {
    consoleType: null,
    forcedType: null,
    xinputOnWindows: true,
    ps4OrPs5Mode: false,
    ps4OrPs5Auto: true,
  },
};
const MOCK_WII_GUITAR: proto.IProfileAssignmentInfo = {
  wiiExt: proto.WiiExtType.WiiGuitarHeroGuitar,
};
const MOCK_INPUTS = ['GuitarHeroGuitar_Green', 'GuitarHeroGuitar_Red', 'GuitarHeroGuitar_Whammy'];

// Marks the Wii guitar in the profile sketch, so its rule and the inputs reading it line up
const SLOT_COLOR = 'grape';

// Numbers a part of the layout sketch, matching the list under it
export function LayoutMarker({ n }: { n: number }) {
  return (
    <Badge circle size="sm" color="orange" style={{ flexShrink: 0 }}>
      {n}
    </Badge>
  );
}

// The numbered list explaining each part of a sketch
export function LayoutMarkerList({
  items,
  start = 1,
}: {
  items: { title: string; bodyKey: string; santroller1Key?: string }[];
  // The first marker's number, for a list carrying on from an earlier one
  start?: number;
}) {
  return (
    <Stack gap="sm">
      {items.map(({ title, bodyKey, santroller1Key }, i) => (
        <Group key={bodyKey} align="flex-start" gap="sm" wrap="nowrap">
          <LayoutMarker n={start + i} />
          <div>
            <Text size="sm" fw={600}>
              {title}
            </Text>
            <Text size="sm">
              <Trans i18nKey={bodyKey} components={strong} />
            </Text>
            {/* How Santroller 1 did the same thing, for those coming from it */}
            {santroller1Key && (
              <Group gap={6} align="flex-start" wrap="nowrap" mt={4}>
                <IconHistory
                  size={14}
                  color="var(--mantine-color-dimmed)"
                  style={{ flexShrink: 0, marginTop: 3 }}
                />
                <Text size="sm" c="dimmed">
                  <Trans i18nKey={santroller1Key} components={strong} />
                </Text>
              </Group>
            )}
          </div>
        </Group>
      ))}
    </Stack>
  );
}

// A profile page tab in the sketch: its heading, add button and contents
function MockSection({
  n,
  title,
  add,
  children,
}: {
  n: number;
  title: string;
  add?: string;
  children: React.ReactNode;
}) {
  return (
    <Stack gap={6}>
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Group gap="xs">
          <Text size="sm" fw={700}>
            {title}
          </Text>
          {add && (
            <Button component="span" size="compact-xs">
              {add}
            </Button>
          )}
        </Group>
        <LayoutMarker n={n} />
      </Group>
      {children}
    </Stack>
  );
}

function MockField({ label, value }: { label: string; value: string }) {
  return (
    <Stack gap={2}>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Paper withBorder radius="sm" px="xs" py={4}>
        <Text size="xs" truncate>
          {value}
        </Text>
      </Paper>
    </Stack>
  );
}

function ProfileSketch() {
  const { t } = useTranslation();
  const ruleParts = getRuleSummaryParts([MOCK_USB_AUTO, MOCK_WII_GUITAR], t);
  const wiiSlot = getProfileSlotLabel(MOCK_WII_GUITAR, 1, t);
  const row = { border: '1px solid var(--mantine-color-default-border)', borderRadius: 4 };

  return (
    <Paper withBorder radius="md" p="sm">
      <Stack gap="sm">
        <MockSection n={1} title={t('inputs.title')} add={t('inputs.add')}>
          {MOCK_INPUTS.map((output) => (
            <Group key={output} justify="space-between" gap="xs" px="xs" py={4} style={row}>
              <Text size="xs" fw={600}>
                {t(`outputs.${output}`)}
              </Text>
              <Badge size="sm" variant="light" color={SLOT_COLOR} tt="none">
                {wiiSlot}
              </Badge>
            </Group>
          ))}
        </MockSection>
        <Divider />
        <MockSection n={2} title={t('leds.section_title')} add={t('leds.add')}>
          <Group gap="xs" px="xs" py={4} style={row}>
            <Box
              w={10}
              h={10}
              bg="green"
              style={{ borderRadius: '50%', flexShrink: 0 }}
              aria-hidden
            />
            <Text size="xs">{t('gettingStarted.layout.mock.ledRow')}</Text>
          </Group>
        </MockSection>
        <Divider />
        <MockSection n={3} title={t('assignments.title')} add={t('assignments.add')}>
          <Group gap={6} px="xs" py={6} style={row}>
            <Text size="xs" fw={700}>
              {t('assignments.rule_title', { num: 1 })}
            </Text>
            <Badge size="xs">{t('state.active')}</Badge>
            {/* The target comes first, then the connected controllers */}
            {ruleParts.map((part, i) => (
              <Badge
                key={part}
                size="sm"
                variant="light"
                color={i === 0 ? 'teal' : SLOT_COLOR}
                tt="none"
              >
                {part}
              </Badge>
            ))}
          </Group>
        </MockSection>
        <Divider />
        <MockSection n={4} title={t('main.settings')}>
          <SimpleGrid cols={2} spacing="xs">
            <MockField
              label={t('main.profile_name.label')}
              value={t('gettingStarted.layout.mock.profileWii')}
            />
            <MockField
              label={t('main.device_to_emulate.label')}
              value={t('subType.GuitarHeroGuitar')}
            />
          </SimpleGrid>
        </MockSection>
      </Stack>
    </Paper>
  );
}

// A sidebar entry in the layout sketch, drawn like the real one but not clickable
function MockNavItem({
  Icon,
  label,
  marker,
  indent,
  badge,
}: {
  Icon: typeof IconSettings;
  label: string;
  marker?: number;
  indent?: boolean;
  badge?: React.ReactNode;
}) {
  return (
    <Group gap={6} px="xs" py={4} pl={indent ? 'lg' : 'xs'} wrap="nowrap">
      <Icon size={14} stroke={1.5} />
      <Text size="xs" style={{ flex: 1 }} truncate>
        {label}
      </Text>
      {badge}
      {marker !== undefined && <LayoutMarker n={marker} />}
    </Group>
  );
}

export function LayoutStep() {
  const { t } = useTranslation();
  const border = '1px solid var(--mantine-color-default-border)';

  const sketch = (
    <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
      <Group justify="space-between" px="xs" py={6} wrap="nowrap" style={{ borderBottom: border }}>
        <Image src="/Icons/logoSide.png" h={20} w="auto" fit="contain" alt="santroller" />
        <Group gap={6} wrap="nowrap">
          <Button
            size="compact-xs"
            color="red"
            leftSection={<IconDeviceFloppy size={12} />}
            tabIndex={-1}
          >
            {t('save.saveChanges', 'Save changes')}
          </Button>
          <LayoutMarker n={1} />
        </Group>
      </Group>
      <Group align="stretch" gap={0} wrap="nowrap">
        {/* Fills the sketch on phones, where the page area is left out */}
        <Stack
          gap={0}
          py={4}
          w={{ base: '100%', xs: 210 }}
          style={{ flexShrink: 0, borderRight: border }}
        >
          <MockNavItem Icon={IconSettings} label={t('nav.main')} marker={2} />
          <MockNavItem Icon={IconSettings} label={t('nav.devices')} marker={3} />
          <MockNavItem Icon={IconAdjustments} label={t('nav.controller')} />
          <MockNavItem Icon={IconTag} label={t('nav.pinLabels')} />
          <MockNavItem Icon={IconPiano} label={t('nav.debug')} />
          <MockNavItem Icon={IconDeviceGamepad3} label={t('nav.profiles')} marker={4} />
          <MockNavItem
            Icon={IconDeviceGamepad3}
            label={t('gettingStarted.layout.mock.profileWii')}
            indent
            badge={<Badge size="xs">{t('main.profile_active', 'Active')}</Badge>}
          />
          <MockNavItem
            Icon={IconDeviceGamepad3}
            label={t('gettingStarted.layout.mock.profileBluetooth')}
            indent
          />
          <MockNavItem Icon={IconPlus} label={t('nav.addProfile')} indent />
          <MockNavItem Icon={IconBook} label={t('nav.documentation')} marker={5} />
        </Stack>
        <Center visibleFrom="xs" p="md" style={{ flex: 1 }}>
          <Text size="xs" c="dimmed" ta="center">
            {t('gettingStarted.layout.mock.page')}
          </Text>
        </Center>
      </Group>
    </Paper>
  );

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t('gettingStarted.layout.intro')}</Text>
      {sketch}
      <LayoutMarkerList
        items={LAYOUT_REGIONS.map((key) => ({
          title: t(`gettingStarted.layout.regions.${key}.title`),
          bodyKey: `gettingStarted.layout.regions.${key}.body`,
        }))}
      />
      <Alert
        variant="light"
        color="blue"
        title={t('gettingStarted.layout.keyIdea.title')}
        icon={<IconBulb size={18} />}
      >
        <Text size="sm">
          <Trans i18nKey="gettingStarted.layout.keyIdea.body" components={strong} />
        </Text>
      </Alert>
      <GoodToKnow keys={['simpleMode', 'backup', 'desktopApp']} />
    </Stack>
  );

  return <StepWorkbench guideContent={guideContent} />;
}

const DEVICE_PARTS = ['status', 'pins', 'add'] as const;

// A device card in the devices sketch, drawn like the real one: its artwork, name and status
function MockDeviceCard({
  image,
  title,
  status,
  connected,
  children,
}: {
  image: string;
  title: string;
  status: string;
  connected: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Paper withBorder radius="md" p="sm">
      <Stack gap="xs" align="stretch">
        {/* The covers are monochrome glyphs, masked so they follow the colour scheme */}
        <Box
          h={48}
          aria-hidden
          style={{
            backgroundColor: 'var(--mantine-color-text)',
            mask: `url(${image}) center / contain no-repeat`,
            WebkitMask: `url(${image}) center / contain no-repeat`,
          }}
        />
        <Text size="sm" fw={700} ta="center">
          {title}
        </Text>
        <Group justify="center" gap={6} wrap="nowrap">
          <Badge size="sm" color={connected ? 'blue' : 'red'} tt="none">
            {status}
          </Badge>
          <LayoutMarker n={1} />
        </Group>
        {children}
      </Stack>
    </Paper>
  );
}

// The Devices page, with a Wii guitar plugged into the board and nothing in its USB host port yet
function DevicesSketch() {
  const { t } = useTranslation();
  return (
    <Paper withBorder radius="md" p="sm">
      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
        <MockDeviceCard
          image="/covers/devices/wii.svg"
          title={t('devices.wii')}
          status={t('connected_with_type', { type: t('wiiExt.WiiGuitarHeroGuitar') })}
          connected
        >
          <Group align="flex-end" gap="xs" wrap="nowrap">
            <SimpleGrid cols={2} spacing="xs" style={{ flex: 1 }}>
              <MockField
                label={t('i2c.sda.label')}
                value={t('i2c.sda.pin', { pin: 18, channel: 1 })}
              />
              <MockField
                label={t('i2c.scl.label')}
                value={t('i2c.scl.pin', { pin: 19, channel: 1 })}
              />
            </SimpleGrid>
            <LayoutMarker n={2} />
          </Group>
        </MockDeviceCard>
        <MockDeviceCard
          image="/covers/devices/usbHost.svg"
          title={t('devices.usbHost')}
          status={t('disconnected')}
          connected={false}
        />
      </SimpleGrid>
      <Group justify="flex-end" gap={6} mt="sm">
        <LayoutMarker n={3} />
        <ThemeIcon radius="xl" size={36}>
          <IconPlus size={20} stroke={1.5} />
        </ThemeIcon>
      </Group>
    </Paper>
  );
}

// What the Devices page holds, before any are added, so the build steps that add them make sense
export function DevicesStep() {
  const { t } = useTranslation();
  const D = 'gettingStarted.devicesPage';

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${D}.intro`)}</Text>
      <DevicesSketch />
      <LayoutMarkerList
        items={DEVICE_PARTS.map((key) => ({
          title: t(`${D}.parts.${key}.title`),
          bodyKey: `${D}.parts.${key}.body`,
        }))}
      />
      <Alert
        variant="light"
        color="blue"
        title={t(`${D}.shared.title`)}
        icon={<IconBulb size={18} />}
      >
        <Text size="sm">
          <Trans i18nKey={`${D}.shared.body`} components={strong} />
        </Text>
      </Alert>
      <GoodToKnow keys={['peripherals', 'sharedPins', 'labels']} />
    </Stack>
  );

  return <StepWorkbench guideContent={guideContent} />;
}

// What's inside a profile, tab by tab. AssignmentsBasicsStep explains the assignments
export function ProfilesStep() {
  const { t } = useTranslation();
  const P = 'gettingStarted.profilePage';

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${P}.intro`)}</Text>
      <ProfileSketch />
      <LayoutMarkerList
        items={PROFILE_SECTIONS.map(({ key, label }) => ({
          title: t(label),
          bodyKey: `${P}.sections.${key}`,
        }))}
      />
      <StepSections keys={['inputs', 'leds']} />
    </Stack>
  );

  return <StepWorkbench guideContent={guideContent} />;
}

// The parts of the standby profile's page the sketch points out, with the labels the page uses
const STANDBY_PARTS = [
  { key: 'whileSuspended', label: 'main.standbyLighting.whileSuspended.label' },
  { key: 'controllers', label: 'main.standbyLighting.controllers.label' },
  { key: 'wake', label: 'main.standbyLighting.wake.label' },
  { key: 'leds', label: 'leds.section_title' },
] as const;

// A simplified copy of the standby profile's page: its settings, then its LEDs
function StandbySketch() {
  const { t } = useTranslation();
  const S = 'gettingStarted.standby.mock';
  const row = { border: '1px solid var(--mantine-color-default-border)', borderRadius: 4 };
  const wiiSlot = getProfileSlotLabel(MOCK_WII_GUITAR, 1, t);

  return (
    <Paper withBorder radius="md" p="sm">
      <Stack gap="sm">
        <MockField label={t('main.profile_name.label')} value={t('profileDefaults.standbyName')} />
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Group gap="xs" wrap="nowrap">
            <Switch size="xs" checked={false} readOnly tabIndex={-1} />
            <Text size="xs" fw={600}>
              {t(STANDBY_PARTS[0].label)}
            </Text>
          </Group>
          <LayoutMarker n={1} />
        </Group>
        <MockSection n={2} title={t(STANDBY_PARTS[1].label)}>
          <Group>
            <Badge size="sm" variant="light" color={SLOT_COLOR} tt="none">
              {wiiSlot}
            </Badge>
          </Group>
        </MockSection>
        <MockSection n={3} title={t(STANDBY_PARTS[2].label)}>
          <Group gap="xs" px="xs" py={4} style={row}>
            <Text size="xs" fw={600}>
              {t('main.standbyLighting.wake.button', { num: 1 })}
            </Text>
            <Text size="xs" c="dimmed">
              {t(`${S}.wakeInput`)}
            </Text>
          </Group>
          <Group>
            <Button component="span" size="compact-xs" variant="light">
              {t('main.standbyLighting.wake.add')}
            </Button>
          </Group>
        </MockSection>
        <Divider />
        <MockSection n={4} title={t(STANDBY_PARTS[3].label)} add={t('leds.add')}>
          <Group gap="xs" px="xs" py={4} style={row}>
            <Box
              w={10}
              h={10}
              bg="blue"
              style={{ borderRadius: '50%', flexShrink: 0 }}
              aria-hidden
            />
            <Text size="xs">{t(`${S}.ledRow`)}</Text>
          </Group>
        </MockSection>
      </Stack>
    </Paper>
  );
}

export function StandbyStep() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const profiles = useConfigStore((state) => state.config.profiles);
  const setActiveProfile = useConfigStore((state) => state.setActiveProfile);
  const addStandbyProfile = useConfigStore((state) => state.addStandbyProfile);
  const standbyIdx = (profiles ?? []).findIndex((profile) => profile.opts?.standbyLighting);

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">
        <Trans i18nKey="gettingStarted.standby.intro" components={strong} />
      </Text>
      {/* Adding it stays on the guide, so the sketch below can be read before opening it */}
      <StepActions>
        {standbyIdx !== -1 ? (
          <Group gap="sm">
            <Button
              variant="light"
              leftSection={<IconMoon size={16} />}
              onClick={() => {
                setActiveProfile(standbyIdx.toString(), 0);
                navigate('/profiles');
              }}
            >
              {t('gettingStarted.standby.open')}
            </Button>
            <Text size="sm" c="dimmed">
              {t('gettingStarted.standby.added')}
            </Text>
          </Group>
        ) : (
          <Group>
            <Button leftSection={<IconMoon size={16} />} onClick={addStandbyProfile}>
              {t('nav.addStandbyLighting')}
            </Button>
          </Group>
        )}
      </StepActions>
      <StandbySketch />
      <LayoutMarkerList
        items={STANDBY_PARTS.map(({ key, label }) => ({
          title: t(label),
          bodyKey: `gettingStarted.standby.parts.${key}`,
        }))}
      />
    </Stack>
  );

  return <StepWorkbench guideContent={guideContent} />;
}

// What to try when something isn't working. The main page links here for a controller that isn't found.
export function TroubleshootingStep() {
  const { t } = useTranslation();
  const T = 'gettingStarted.troubleshooting';
  const guideContent = (
    <Stack gap="sm">
      {PROBLEMS.map((key) => (
        <Paper key={key} withBorder radius="md" p="md">
          <Text fw={600}>{t(`${T}.${key}.problem`)}</Text>
          <Text size="sm" mt={4}>
            <Trans i18nKey={`${T}.${key}.fix`} components={strong} />
          </Text>
        </Paper>
      ))}
    </Stack>
  );
  return <StepWorkbench guideContent={guideContent} />;
}

const S1_CHANGES = ['changes', 'profiles', 'modes', 'devices', 'festival'] as const;
const S1_NEW = ['controllers', 'outputs', 'phone', 'updates'] as const;

// What someone used to Santroller 1 needs to know: whether theirs can move over, what happens to its
// settings, and where things went. The main page moves it over, and links here.
export function Santroller1Step() {
  const { t } = useTranslation();
  const K = 'gettingStarted.santroller1';
  const mainLink = { main: <Anchor component={Link} to="/" inherit /> };
  const guideContent = (
    <Stack gap="lg">
      <div>
        <Title order={3} size="h5" mb={4}>
          {t(`${K}.works.title`)}
        </Title>
        <Text size="sm">
          <Trans
            i18nKey={`${K}.works.body`}
            components={{
              legacyLink: (
                <Anchor
                  href="https://legacy.santroller.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  inherit
                />
              ),
            }}
          />
        </Text>
      </div>
      <div>
        <Title order={3} size="h5" mb={4}>
          {t(`${K}.settings.title`)}
        </Title>
        <Text size="sm">
          <Trans i18nKey={`${K}.settings.body`} components={{ ...strong, ...mainLink }} />
        </Text>
      </div>
      <div>
        <Title order={3} size="h5" mb="xs">
          {t(`${K}.changes.title`)}
        </Title>
        <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
          <Table verticalSpacing="sm" horizontalSpacing="md">
            <Table.Thead>
              <Table.Tr>
                <Table.Th w="45%">{t(`${K}.changes.before`)}</Table.Th>
                <Table.Th>{t(`${K}.changes.now`)}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {S1_CHANGES.map((key) => (
                <Table.Tr key={key} style={{ verticalAlign: 'top' }}>
                  <Table.Td>
                    <Text size="sm" c="dimmed">
                      {t(`${K}.changes.rows.${key}.before`)}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">
                      <Trans i18nKey={`${K}.changes.rows.${key}.now`} components={strong} />
                    </Text>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Paper>
      </div>
      <div>
        <Title order={3} size="h5" mb={4}>
          {t(`${K}.new.title`)}
        </Title>
        <List size="sm" spacing={4}>
          {S1_NEW.map((key) => (
            <List.Item key={key}>{t(`${K}.new.items.${key}`)}</List.Item>
          ))}
        </List>
      </div>
    </Stack>
  );
  return <StepWorkbench guideContent={guideContent} />;
}
