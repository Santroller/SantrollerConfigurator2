import { useEffect, useRef } from 'react';
import { IconArrowRight, IconCircleCheck, IconInfoCircle, IconTool } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  Button,
  Chip,
  Container,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import {
  CompatibilityEntry,
  CONSOLE_GROUPS,
  LINKS,
  OLD_TABS,
} from '@/components/Compatibility/consoles';
import { Rich } from '@/guides/consoles/guideText';

const K = 'compatibility';
// Keeps its size, lined up with the first line of the text next to it
const ICON = { flexShrink: 0, marginTop: 2 };
const CONSOLES = CONSOLE_GROUPS.flatMap((group) => group.consoles);

export function CompatibilityPage() {
  const { hash } = useLocation();
  const moved = OLD_TABS[hash.slice(1)];
  return moved ? <Navigate to={moved} replace /> : <ConsolePicker />;
}

// Pick a console, and see what it plays. The console is in the URL (?console=<id>), so it can be linked to
// and is still picked when coming back from a guide.
function ConsolePicker() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const picked = CONSOLES.find(({ id }) => id === searchParams.get('console'));
  const results = useRef<HTMLDivElement>(null);

  // On a phone the consoles fill the screen, so what was picked would be out of view below them
  useEffect(() => {
    const top = results.current?.getBoundingClientRect().top;
    if (picked && top !== undefined && top > window.innerHeight * 0.5) {
      results.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [picked]);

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

        <Chip.Group
          value={picked?.id ?? null}
          onChange={(id) => setSearchParams({ console: id as string }, { replace: true })}
        >
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg" verticalSpacing="md">
            {CONSOLE_GROUPS.map((group) => (
              <Stack key={group.id} gap={6} role="group" aria-label={t(`${K}.groups.${group.id}`)}>
                <Text size="sm" fw={600}>
                  {t(`${K}.groups.${group.id}`)}
                </Text>
                <Group gap="xs">
                  {group.consoles.map(({ id }) => (
                    <Chip key={id} value={id} radius="md">
                      {t(`${K}.consoles.${id}`)}
                    </Chip>
                  ))}
                </Group>
              </Stack>
            ))}
          </SimpleGrid>
        </Chip.Group>

        {picked && (
          <Stack gap="sm" ref={results} style={{ scrollMarginTop: 72 }}>
            <Title order={2} size="h3">
              {t(`${K}.consoles.${picked.id}`)}
            </Title>
            {picked.entries.map((entry) => (
              <EntryCard key={entry.id} entry={entry} />
            ))}
          </Stack>
        )}
      </Stack>
    </Container>
  );
}

// Some of a console's games: what plays them, and whether that needs anything more
function EntryCard({ entry }: { entry: CompatibilityEntry }) {
  const { t, i18n } = useTranslation();
  const E = `${K}.entries.${entry.id}`;
  const needs = i18n.exists(`${E}.need`);
  return (
    <Paper withBorder radius="md" p="md">
      <Stack gap="sm">
        <Title order={3} size="h5">
          {t(`${E}.games`)}
        </Title>
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
          <Detail label={t(`${K}.use`)} textKey={`${E}.use`} />
          <Detail label={t(`${K}.connect`)} textKey={`${E}.connect`} />
          <div>
            <Text size="xs" c="dimmed">
              {t(`${K}.need`)}
            </Text>
            <Group gap={6} wrap="nowrap" align="flex-start">
              {needs ? (
                <IconTool size={16} style={ICON} color="var(--mantine-color-orange-text)" />
              ) : (
                <IconCircleCheck size={16} style={ICON} color="var(--mantine-color-teal-text)" />
              )}
              <Text size="sm" style={{ flex: 1 }}>
                {needs ? <Rich i18nKey={`${E}.need`} /> : t(`${K}.nothing`)}
              </Text>
            </Group>
          </div>
        </SimpleGrid>
        {i18n.exists(`${E}.note`) && (
          <Group gap={6} wrap="nowrap" align="flex-start">
            <IconInfoCircle size={16} style={ICON} color="var(--mantine-color-dimmed)" />
            <Text size="sm" c="dimmed" style={{ flex: 1 }}>
              <Rich i18nKey={`${E}.note`} />
            </Text>
          </Group>
        )}
        {entry.links && (
          <Group gap="xs">
            {entry.links.map((id) => (
              <Button
                key={id}
                component={Link}
                to={LINKS[id]}
                size="xs"
                variant="light"
                rightSection={<IconArrowRight size={14} />}
              >
                {t(`${K}.links.${id}`)}
              </Button>
            ))}
          </Group>
        )}
      </Stack>
    </Paper>
  );
}

function Detail({ label, textKey }: { label: string; textKey: string }) {
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="sm">
        <Rich i18nKey={textKey} />
      </Text>
    </div>
  );
}
