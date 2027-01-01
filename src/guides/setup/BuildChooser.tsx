import { IconBook } from '@tabler/icons-react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Anchor, Button, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GUIDE_REGISTRY } from '../registry';
import { needsProfile, prepareBuildProfile } from './buildProfile';
import { MAIN_BUILDS } from './builds';
import { skipGuide } from './skipGuide';

const C = 'addProfiles.builds';

// What setting a build up without its guide does. Bluetooth has no pins of its own.
function skipText(build: string) {
  if (build === 'bt-receiver') {
    return `${C}.skip.controllers`;
  }
  return needsProfile(build) ? `${C}.skip.pins` : `${C}.skip.pinsThenControllers`;
}

// A build, and the ways to start it as buttons of their own, so neither is missed
function BuildCard({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <Paper withBorder radius="md" p="md">
      <Stack h="100%" justify="space-between" gap="md">
        <div>
          <Text size="sm" fw={600}>
            {title}
          </Text>
          <Text size="xs" c="dimmed">
            {body}
          </Text>
        </div>
        <Stack gap="xs">{children}</Stack>
      </Stack>
    </Paper>
  );
}

/**
 * The builds to start a controller without any profiles from: each opens its guide, or is set up the
 * way its guide would. manual is where to pick kinds of controller instead, which is also what's left
 * to do for a build that controllers plug into. onStart is called before a profile is added.
 */
export function BuildChooser({ manual, onStart }: { manual: string; onStart: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const updating = useConfigStore((state) => state.updating);
  const named = (action: string, id: string) =>
    t(`${C}.actionLabel`, { action, build: t(`guides.${id}.title`) });
  return (
    <Stack gap="lg">
      <div>
        <Title order={1} size="h2">
          {t('addProfiles.builds.title')}
        </Title>
        <Text size="sm" c="dimmed">
          {t(`${C}.description`)}
        </Text>
      </div>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="sm">
        {MAIN_BUILDS.filter((id) => GUIDE_REGISTRY[id]).map((id) => (
          <BuildCard key={id} title={t(`guides.${id}.title`)} body={t(`guides.${id}.subtitle`)}>
            <Button
              component={Link}
              to={`/guides/${id}`}
              size="xs"
              variant="light"
              fullWidth
              leftSection={<IconBook size={14} />}
              aria-label={named(t(`${C}.follow`), id)}
              onClick={() => {
                onStart();
                prepareBuildProfile(id);
              }}
            >
              {t(`${C}.follow`)}
            </Button>
            <Button
              size="xs"
              variant="default"
              fullWidth
              disabled={updating}
              aria-label={named(t(skipText(id)), id)}
              onClick={() => {
                onStart();
                navigate(skipGuide(id) ? '/profiles' : manual);
              }}
            >
              {t(skipText(id))}
            </Button>
          </BuildCard>
        ))}
        <BuildCard title={t('guides.setup.build.other.title')} body={t(`${C}.other`)}>
          <Button component={Link} to={manual} size="xs" variant="default" fullWidth>
            {t(`${C}.skip.controllers`)}
          </Button>
        </BuildCard>
      </SimpleGrid>
      <Text size="sm" c="dimmed">
        <Trans
          i18nKey={`${C}.haveConfig`}
          components={{ main: <Anchor component={Link} to="/" inherit /> }}
        />
      </Text>
    </Stack>
  );
}
