import { IconArrowLeft } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Box, Button, Container, Group, Stack, Text, Title } from '@mantine/core';
import { Layout } from '@/components/Layout/Layout';
import { OldFirmwareAlert } from '@/components/OldFirmwareAlert';
import { GuideStepNav } from '@/guides/components/GuideStepNav';
import { GuideDeviceGateContext } from '@/guides/components/StepActions';
import { DIRECT_PICO_GUITAR_GUIDE } from '@/guides/guitar/guitarGuide';
import { CONTEXTUAL_GUIDE_REGISTRY, getLocalizedGuide, useGuideById } from '@/guides/registry';
import { useGuideSteps } from '@/guides/useGuideSteps';
import { useVisibleSteps } from '@/guides/useVisibleSteps';

export function GuidePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { guideId } = useParams<{ guideId?: string }>();
  // Steps that only test the controller are left out until one is connected
  const guide = useVisibleSteps(
    useGuideById(guideId) ?? getLocalizedGuide(DIRECT_PICO_GUITAR_GUIDE, t),
    { requireDevice: true }
  );
  // The basics guides are opened from the docs menu, so lead back to the main page. The other
  // unlisted guides are opened from the Profiles page.
  const basics = guide.category === 'basics';
  const contextual = guide.id in CONTEXTUAL_GUIDE_REGISTRY;
  const returnPath = basics ? '/' : contextual ? '/profiles' : '/guides';
  const returnLabel = basics
    ? 'guides.backHome'
    : contextual
      ? 'guides.backToProfiles'
      : 'guides.backToCatalog';

  // Finishing starts the guide over next time and returns to its entry point
  const { activeStep, currentStep, setStep, stepProps } = useGuideSteps(guide, () => {
    setStep(0);
    navigate(returnPath);
  });
  const StepComponent = currentStep.render;

  return (
    <Layout>
      <Container size="xl" px="md" pb="xl">
        {/* Navigation Breadcrumb & Header */}
        <Stack gap="xs" mb="lg">
          <Group justify="space-between" align="center">
            <Button
              component={Link}
              to={returnPath}
              variant="subtle"
              size="xs"
              color="gray"
              leftSection={<IconArrowLeft size={14} />}
              px={0}
            >
              {t(returnLabel)}
            </Button>

            <Text size="xs" c="dimmed">
              {t('guides.stepOf', {
                current: activeStep + 1,
                total: guide.steps.length,
              })}
            </Text>
          </Group>

          <div>
            <Title order={1} size="h3" fw={700}>
              {guide.title}
            </Title>
            <Text size="sm" c="dimmed" mt={2}>
              {guide.subtitle}
            </Text>
          </div>
        </Stack>

        {/* The basics guides only explain the configurator, so need no controller */}
        {!basics && <OldFirmwareAlert guide mb="md" />}

        {/* Step Chapters Navigation */}
        <GuideStepNav
          guideId={guide.id}
          steps={guide.steps}
          activeStep={activeStep}
          onStepClick={setStep}
        />

        {/* Active Step Content */}
        <Box mt="md">
          <GuideDeviceGateContext value>
            <StepComponent {...stepProps} />
          </GuideDeviceGateContext>
        </Box>
      </Container>
    </Layout>
  );
}
