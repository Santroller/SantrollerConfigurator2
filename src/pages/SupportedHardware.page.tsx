import { useMemo, useState } from 'react';
import {
  IconAlertTriangle,
  IconArrowRight,
  IconExternalLink,
  IconSearch,
} from '@tabler/icons-react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Accordion,
  Alert,
  Badge,
  Button,
  Chip,
  Container,
  Flex,
  Group,
  List,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import {
  HARDWARE_GROUPS,
  HardwareItem,
  HardwareText,
} from '@/components/SupportedHardware/hardware';
import { RichItems } from '@/guides/consoles/guideText';

const K = 'supportedHardware';
const ALL = 'all';

type ShownItem = HardwareItem & HardwareText;

const matches = (item: ShownItem, query: string) =>
  [item.name, item.short, item.description, item.connects, item.warning, ...item.details].some(
    (text) => text?.toLowerCase().includes(query)
  );

export function SupportedHardwarePage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState(ALL);
  const query = search.toLowerCase().trim();

  const catalog = useMemo(
    () =>
      HARDWARE_GROUPS.map((group) => ({
        ...group,
        items: group.items.map((item): ShownItem => ({
          ...item,
          ...(t(`${K}.items.${item.id}`, { returnObjects: true }) as HardwareText),
        })),
      })),
    [t]
  );

  const groups = catalog
    .filter(({ id }) => picked === ALL || id === picked)
    .map((group) => ({ ...group, items: group.items.filter((item) => matches(item, query)) }))
    .filter(({ items }) => items.length > 0);

  return (
    <Container size="xl" px="md" pb="xl">
      <Stack gap="lg">
        <div>
          <Title order={1} size="h2" fw={700}>
            {t(`${K}.title`)}
          </Title>
          <Text size="sm" c="dimmed">
            {t(`${K}.subtitle`)}
          </Text>
        </div>

        <Stack gap="sm">
          <TextInput
            placeholder={t(`${K}.searchPlaceholder`)}
            aria-label={t(`${K}.searchPlaceholder`)}
            leftSection={<IconSearch size={16} />}
            value={search}
            // Searches everything, whichever group was being looked at
            onChange={(event) => {
              setSearch(event.currentTarget.value);
              setPicked(ALL);
            }}
            maw={400}
          />
          <Chip.Group value={picked} onChange={(value) => setPicked(value as string)}>
            <Group gap="xs">
              {[ALL, ...HARDWARE_GROUPS.map(({ id }) => id)].map((id) => (
                <Chip key={id} value={id} radius="md" size="xs">
                  {id === ALL ? t(`${K}.all`) : t(`${K}.groups.${id}.title`)}
                </Chip>
              ))}
            </Group>
          </Chip.Group>
        </Stack>

        {groups.map(({ id, items }) => (
          <Stack key={id} gap="sm">
            <div>
              <Title order={2} size="h4">
                {t(`${K}.groups.${id}.title`)}
              </Title>
              <Text size="sm" c="dimmed">
                {t(`${K}.groups.${id}.description`)}
              </Text>
            </div>
            {id === 'boards' && !query && <BoardAdvice />}
            <HardwareList items={items} />
          </Stack>
        ))}

        {groups.length === 0 && (
          <Text c="dimmed" size="sm">
            {t(`${K}.noneFound`, { query: search })}
          </Text>
        )}
      </Stack>
    </Container>
  );
}

// Which board to buy, and the one thing that goes wrong buying it
function BoardAdvice() {
  const { t } = useTranslation();
  return (
    <>
      <Paper withBorder radius="md" p="md">
        <Title order={3} size="h5" mb="xs">
          {t(`${K}.advice.title`)}
        </Title>
        <List size="sm" spacing={4}>
          <RichItems i18nKey={`${K}.advice.items`} />
        </List>
      </Paper>
      <Alert
        icon={<IconAlertTriangle size={18} />}
        title={t(`${K}.cloneWarningTitle`)}
        color="yellow"
        variant="light"
        radius="md"
      >
        <Text size="sm">
          <Trans i18nKey={`${K}.cloneWarningBody`} />
        </Text>
      </Alert>
    </>
  );
}

// A row for each part, which opens for the details
function HardwareList({ items }: { items: ShownItem[] }) {
  const { t } = useTranslation();
  return (
    <Accordion
      variant="contained"
      radius="md"
      order={3}
      multiple
      styles={{
        control: { paddingBlock: 0 },
        label: { paddingBlock: 'var(--mantine-spacing-xs)' },
      }}
    >
      {items.map((item) => (
        <Accordion.Item key={item.id} value={item.id}>
          <Accordion.Control>
            {/* In columns, or one above the other on a phone. The badge is in here too, so that the name's
                width, and where the summary starts, is the same with or without one. */}
            <Flex
              direction={{ base: 'column', md: 'row' }}
              align={{ base: 'flex-start', md: 'center' }}
              columnGap="md"
              rowGap={2}
              pr="sm"
            >
              <Text size="sm" fw={600} w={{ base: undefined, md: '42%' }} style={{ flexShrink: 0 }}>
                {item.name}
              </Text>
              <Text size="sm" c="dimmed" flex={{ base: undefined, md: 1 }}>
                {item.short}
              </Text>
              {item.flag && (
                <Badge color="yellow" variant="light" tt="none" style={{ flexShrink: 0 }}>
                  {item.flag}
                </Badge>
              )}
            </Flex>
          </Accordion.Control>
          <Accordion.Panel>
            <Stack gap="sm" maw={900}>
              <Text size="sm">{item.description}</Text>
              {item.warning && (
                <Alert variant="light" color="yellow" icon={<IconAlertTriangle size={16} />}>
                  <Text size="sm">{item.warning}</Text>
                </Alert>
              )}
              <List size="sm" spacing={4}>
                {item.details.map((detail) => (
                  <List.Item key={detail}>{detail}</List.Item>
                ))}
              </List>
              <Text size="sm" c="dimmed">
                {t(`${K}.connects`, { how: item.connects })}
              </Text>
              {item.guide && <GuideButton to={item.guide} />}
            </Stack>
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion>
  );
}

function GuideButton({ to }: { to: string }) {
  const { t } = useTranslation();
  if (to.startsWith('http')) {
    return (
      <Group>
        <Button
          component="a"
          href={to}
          target="_blank"
          rel="noopener noreferrer"
          size="xs"
          variant="light"
          rightSection={<IconExternalLink size={14} />}
        >
          {t(`${K}.legacyDocs`)}
        </Button>
      </Group>
    );
  }
  const id = to.match(/^\/guides\/([^?]+)/)?.[1];
  return (
    <Group>
      <Button
        component={Link}
        to={to}
        size="xs"
        variant="light"
        rightSection={<IconArrowRight size={14} />}
      >
        {t(id ? `guides.${id}.title` : 'guides.catalogTitle')}
      </Button>
    </Group>
  );
}
