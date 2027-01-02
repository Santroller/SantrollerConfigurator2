import { useEffect } from 'react';
import { IconArrowLeft } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { Button, Container, Group, Stack, Text, Title } from '@mantine/core';
import { OldFirmwareAlert } from '@/components/OldFirmwareAlert';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideSections } from '@/guides/components/GuideSections';
import { GuideDeviceGateContext } from '@/guides/components/StepActions';
import { GH_GUITAR_GUIDE, RB_GUITAR_GUIDE } from '@/guides/guitar/guitarGuide';
import { guitarFamilyOf } from '@/guides/guitar/guitarMappingUtils';
import { CONTEXTUAL_GUIDE_REGISTRY, useGuideById } from '@/guides/registry';
import { returnBuild } from '@/guides/setup/builds';
import { GuideDefinition } from '@/guides/types';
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

// Keeps the inputs coming in while a guide is open, as the sidebar stops them on its way here and a
// guide's steps light up as things are pressed. A save stops them itself, and starts them again after.
function useLiveInputs() {
  const stopped = useConfigStore((state) => state.connected && !state.writing && !state.polling);
  const pollInputs = useConfigStore((state) => state.pollInputs);
  useEffect(() => {
    if (stopped) {
      pollInputs(true);
    }
  }, [stopped, pollInputs]);
  useEffect(() => () => pollInputs(false), [pollInputs]);
}

function Guide({ guide: whole }: { guide: GuideDefinition }) {
  useLiveInputs();
  // Steps that only test the controller are left out until one is connected
  const guide = useVisibleSteps(whole);
  return guide.page ? (
    <SectionsGuide guide={guide} page={guide.page} />
  ) : (
    <SingleGuide guide={guide} />
  );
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
function GuideShell({ guide, children }: { guide: GuideDefinition; children: React.ReactNode }) {
  const { t } = useTranslation();
  const { basics, returnPath, returnLabel } = guideReturn(guide);
  const [searchParams] = useSearchParams();
  // The build guide this was opened from the end of
  const build = returnBuild(searchParams);
  return (
    <Container size="xl" px="md" pb="xl">
      {/* Navigation Breadcrumb & Header */}
      <Stack gap="xs" mb="lg">
        <Group justify="space-between" align="center">
          <Button
            component={Link}
            to={build ? `/guides/${build}?step=extras` : returnPath}
            variant="subtle"
            size="xs"
            color="gray"
            leftSection={<IconArrowLeft size={14} />}
            px={0}
          >
            {build
              ? t('guides.backToBuild', { build: t(`guides.${build}.title`) })
              : t(returnLabel)}
          </Button>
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
      {!basics && !guide.readingOnly && <OldFirmwareAlert mb="md" />}

      {children}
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
  const { basics } = guideReturn(guide);
  return (
    <GuideShell guide={guide}>
      <page.header />
      <GuideDeviceGateContext value={blocked ? 'blocked' : !basics}>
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
        <step.render />
      </GuideDeviceGateContext>
    </GuideShell>
  );
}
