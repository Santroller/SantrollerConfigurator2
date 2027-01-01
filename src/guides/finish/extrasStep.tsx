import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Anchor, SimpleGrid, Stack, Text } from '@mantine/core';
import { StepWorkbench } from '../components/StepWorkbench';
import { extraLink, extrasFor, fromBuild, hasUsbPort } from '../setup/builds';
import { GuideCard } from '../setup/GuideCard';

const E = 'guides.finish.extras';

// Parts that go on top of a build, each with a guide of its own that leads back here
export function ExtrasStep({ build }: { build: string }) {
  const { t } = useTranslation();

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${E}.intro`)}</Text>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="sm">
        {extrasFor(build).map((extra) => (
          <GuideCard
            key={extra}
            title={t(`${E}.${extra}.title`)}
            // A USB host build already has the port the controller plugs into
            body={t(
              extra === 'console-auth' && hasUsbPort(build)
                ? `${E}.${extra}.bodyUsbHost`
                : `${E}.${extra}.body`
            )}
            to={fromBuild(extraLink(extra, build), build)}
          />
        ))}
      </SimpleGrid>
      <Text size="sm" c="dimmed">
        <Trans
          i18nKey={`${E}.using`}
          components={{
            profiles: (
              <Anchor component={Link} to="/guides/using-santroller?step=yourProfiles" inherit />
            ),
            standby: <Anchor component={Link} to="/guides/using-santroller?step=standby" inherit />,
          }}
        />
      </Text>
    </Stack>
  );

  return <StepWorkbench guideContent={guideContent} />;
}
