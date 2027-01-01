import { IconArrowLeft, IconArrowRight } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { Box, Button, Container, Group, Stack, Text, Title } from '@mantine/core';
import { OldFirmwareAlert } from '@/components/OldFirmwareAlert';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideSectionContext, GuideSections } from '@/guides/components/GuideSections';
import { GuideStepNav } from '@/guides/components/GuideStepNav';
import { GuideDeviceGateContext } from '@/guides/components/StepActions';
import { GH_GUITAR_GUIDE, RB_GUITAR_GUIDE } from '@/guides/guitar/guitarGuide';
import { guitarFamilyOf } from '@/guides/guitar/guitarMappingUtils';
import { CONTEXTUAL_GUIDE_REGISTRY, useGuideById } from '@/guides/registry';
import { setupReturn } from '@/guides/setup/setupPath';
import { GuideDefinition } from '@/guides/types';
import { useGuideSteps } from '@/guides/useGuideSteps';
import { useVisibleSteps } from '@/guides/useVisibleSteps';

// The guide both guitars had before each got its own, which links still point to
const OLD_GUITAR_GUIDE = 'direct-pico-guitar';

export function GuidePage() {
  const { guideId } = useParams<{ guideId?: string }>();
  const { search } = useLocation();
  const guide = useGuideById(guideId);
  const rockBand = useConfigStore(
    (state) => guitarFamilyOf(state.config.profiles?.[state.currentProfile]) === 'rb'
  );
  if (guideId === OLD_GUITAR_GUIDE) {
    const { id } = rockBand ? RB_GUITAR_GUIDE : GH_GUITAR_GUIDE;
    return <Navigate to={`/guides/${id}${search}`} replace />;
  }
  return guide ? <Guide key={guide.id} guide={guide} /> : <Navigate to="/guides" replace />;
}

function Guide({ guide: whole }: { guide: GuideDefinition }) {
  // Steps that only test the controller are left out until one is connected
  const guide = useVisibleSteps(whole);
  if (guide.page) {
    return <SectionsGuide guide={guide} page={guide.page} />;
  }
  return whole.steps.length === 1 ? <SingleGuide guide={guide} /> : <StepsGuide guide={guide} />;
}

// Where a guide goes back to
function guideReturn(guide: GuideDefinition) {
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
  return { basics, returnPath, returnLabel };
}

// What every guide's page has around it
function GuideShell({
  guide,
  position,
  children,
}: {
  guide: GuideDefinition;
  position?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { basics, returnPath, returnLabel } = guideReturn(guide);
  const [searchParams] = useSearchParams();
  // The setup guide's step this was opened from
  const setupStep = setupReturn(searchParams);
  return (
    <Container size="xl" px="md" pb="xl">
      {/* Navigation Breadcrumb & Header */}
      <Stack gap="xs" mb="lg">
        <Group justify="space-between" align="center">
          <Button
            component={Link}
            to={setupStep ? `/setup?step=${setupStep}` : returnPath}
            variant="subtle"
            size="xs"
            color="gray"
            leftSection={<IconArrowLeft size={14} />}
            px={0}
          >
            {t(setupStep ? 'guides.backToSetup' : returnLabel)}
          </Button>

          {position}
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
      {!basics && !guide.readingOnly && <OldFirmwareAlert guide inSetup={!!setupStep} mb="md" />}

      {children}

      {setupStep && (
        <Group justify="flex-end" mt="lg">
          <Button
            component={Link}
            to="/setup?step=extras"
            rightSection={<IconArrowRight size={16} />}
          >
            {t('guides.continueSetup')}
          </Button>
        </Group>
      )}
    </Container>
  );
}

// All of a guide's parts on one page, for those that can be done in any order
function SectionsGuide({
  guide,
  page,
}: {
  guide: GuideDefinition;
  page: NonNullable<GuideDefinition['page']>;
}) {
  const blocked = page.useBlocked();
  return (
    <GuideShell guide={guide}>
      <page.header />
      <GuideDeviceGateContext value={blocked ? 'blocked' : true}>
        <GuideSections steps={guide.steps} notice={blocked ? <page.notice /> : undefined} />
      </GuideDeviceGateContext>
    </GuideShell>
  );
}

// A guide with only one part, which is the whole page
function SingleGuide({ guide }: { guide: GuideDefinition }) {
  const [step] = guide.steps;
  return (
    <GuideShell guide={guide}>
      <GuideDeviceGateContext value>
        <GuideSectionContext value>
          <step.render />
        </GuideSectionContext>
      </GuideDeviceGateContext>
    </GuideShell>
  );
}

// A guide a step at a time
function StepsGuide({ guide }: { guide: GuideDefinition }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { returnPath } = guideReturn(guide);

  // Finishing starts the guide over next time and returns to its entry point
  const { activeStep, currentStep, setStep, stepProps } = useGuideSteps(guide, () => {
    setStep(0);
    navigate(returnPath);
  });
  const StepComponent = currentStep.render;

  return (
    <GuideShell
      guide={guide}
      position={
        <Text size="xs" c="dimmed">
          {t('guides.stepOf', {
            current: activeStep + 1,
            total: guide.steps.length,
          })}
        </Text>
      }
    >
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
    </GuideShell>
  );
}
