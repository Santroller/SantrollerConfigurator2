import { IconArrowRight } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Alert, Button, Group, List, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { CONSOLE_AUTH_LINK } from '../usb/usbHostUtils';
import { Rich, RichItems } from './guideText';

const K = 'guides.console-auth';
const CONSOLES = ['xbone', 'ps4', 'ps5'] as const;

function GuideButton({ to, label }: { to: string; label: string }) {
  return (
    <Button
      component={Link}
      to={to}
      variant="light"
      size="xs"
      rightSection={<IconArrowRight size={14} />}
    >
      {label}
    </Button>
  );
}

// What each console that checks controllers accepts, and what gets around it
export function AuthConsolesStep() {
  const { t } = useTranslation();
  const S = `${K}.consoles`;
  return (
    <Stack gap="md" maw={900}>
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
        {CONSOLES.map((id) => (
          <Paper key={id} withBorder radius="md" p="md">
            <Title order={3} size="h5" mb={4}>
              {t(`${S}.rows.${id}.console`)}
            </Title>
            <Text size="sm" fw={500} mb={4}>
              {t(`${S}.rows.${id}.hardware`)}
            </Text>
            <Text size="sm" c="dimmed">
              {t(`${S}.rows.${id}.notes`)}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>
      <Group gap="xs">
        <GuideButton to={CONSOLE_AUTH_LINK} label={t(`${S}.portLink`)} />
        <GuideButton to="/guides/xbox-auth" label={t(`${S}.chipLink`)} />
      </Group>
      <Title order={3} size="h5">
        {t(`${S}.notNeededTitle`)}
      </Title>
      <List size="sm" spacing="xs">
        <RichItems i18nKey={`${S}.notNeeded`} />
      </List>
    </Stack>
  );
}

export function WlaStep() {
  const { t } = useTranslation();
  const S = `${K}.wla`;
  return (
    <Stack gap="sm" maw={900}>
      <Text size="sm">
        <Rich i18nKey={`${S}.body`} />
      </Text>
      <List size="sm" spacing="xs">
        <RichItems i18nKey={`${S}.games`} />
      </List>
      <Title order={3} size="h5">
        {t(`${S}.swapTitle`)}
      </Title>
      <List type="ordered" size="sm" spacing="xs">
        <RichItems i18nKey={`${S}.swapSteps`} />
      </List>
      <Text size="sm" c="dimmed">
        {t(`${S}.swapNote`)}
      </Text>
      <Alert color="blue" variant="light" title={t(`${S}.windowsTitle`)}>
        <Text size="sm">{t(`${S}.windowsBody`)}</Text>
      </Alert>
      <Group>
        <GuideButton to={CONSOLE_AUTH_LINK} label={t(`${S}.buildGuideLink`)} />
      </Group>
    </Stack>
  );
}
