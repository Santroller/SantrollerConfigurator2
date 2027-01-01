import { useMemo } from 'react';
import { IconCheck, IconCpu, IconPlug } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Container, Group, Stack, Text, Title } from '@mantine/core';
import { MigratePrompt } from '@/components/Migrate/MigratePrompt';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideStepNav } from '@/guides/components/GuideStepNav';
import { getLocalizedGuide } from '@/guides/registry';
import { getSetupGuide } from '@/guides/setup/setupGuide';
import { useSetupPath } from '@/guides/setup/setupPath';
import { useGuideSteps } from '@/guides/useGuideSteps';

export function SetupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const path = useSetupPath((state) => state.path);
  const build = useSetupPath((state) => state.build);
  const flashedHere = useSetupPath((state) => state.flashedHere);
  const clearOpened = useSetupPath((state) => state.clearOpened);
  const guide = useMemo(
    () => getLocalizedGuide(getSetupGuide(path, build, flashedHere), t),
    [t, path, build, flashedHere]
  );
  // A controller that came from a seller is already configured and mapped. Sellers setting
  // up their own devices don't need telling.
  const sellerName = useConfigStore((state) => state.toolInfo?.name);
  const fromSeller = useConfigStore(
    (state) => state.connected && state.toolInfo != null && !state.seller
  );

  // Finishing starts the guide over next time and heads to the main page
  const { activeStep, currentStep, setStep, stepProps } = useGuideSteps(guide, () => {
    setStep(0);
    clearOpened();
    navigate('/');
  });
  const StepComponent = currentStep.render;

  return (
    <Container size="xl" px="md" pb="xl">
      <Stack gap="xs" mb="lg">
        <Group justify="space-between" align="flex-start" wrap="wrap">
          <div>
            <Title order={1} size="h3" fw={700}>
              {guide.title}
            </Title>
            <Text size="sm" c="dimmed" mt={2}>
              {guide.subtitle}
            </Text>
          </div>

          <Group gap="xs" align="center">
            <Text size="xs" c="dimmed">
              {t('guides.stepOf', { current: activeStep + 1, total: guide.steps.length })}
            </Text>
            <Button
              variant="light"
              size="xs"
              component={Link}
              to="/supported-hardware"
              leftSection={<IconCpu size={14} />}
            >
              {t('nav.supportedHardware', 'Supported Hardware')}
            </Button>
            <Button
              variant="subtle"
              size="xs"
              component={Link}
              to="/guides"
              leftSection={<IconPlug size={14} />}
            >
              {t('guides.catalogTitle', 'Build Guides')}
            </Button>
          </Group>
        </Group>
      </Stack>

      {/* The flash step has the alert for picking a Pico */}
      <MigratePrompt chooser={false} />

      {fromSeller && (
        <Alert
          variant="light"
          color="teal"
          radius="md"
          mb="lg"
          icon={<IconCheck />}
          title={t('guides.setup.seller.connectedTitle')}
        >
          <Text size="sm">
            {sellerName
              ? t('guides.setup.seller.connectedNamed', { name: sellerName })
              : t('guides.setup.seller.connected')}
          </Text>
          <Button component={Link} to="/" size="xs" mt="sm">
            {t('guides.setup.seller.goToMain')}
          </Button>
        </Alert>
      )}

      <GuideStepNav
        guideId={guide.id}
        steps={guide.steps}
        activeStep={activeStep}
        onStepClick={setStep}
      />

      <Box mt="md">
        <StepComponent {...stepProps} nested />
      </Box>
    </Container>
  );
}
