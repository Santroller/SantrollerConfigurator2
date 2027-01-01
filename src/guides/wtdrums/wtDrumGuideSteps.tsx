import { IconAlertTriangle } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, List, Stack, Text } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { BrainStatusBadge } from '../bhdrums/bhDrumGuideSteps';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { GuideStepProps } from '../types';
import {
  addWtDrumDriver,
  findWtDrum,
  isWtDrumConfigured,
  WT_CONNECTOR,
  wtPins,
} from './wtDrumSetup';

const P = 'guides.wt-drums.steps';

// The driver's pins, which can be changed on the wiring step once it's added
function useWtPins() {
  return wtPins(useConfigStore((state) => findWtDrum(state)?.device.worldTourDrum));
}

// Supplies
export function WtDrumIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.wt-intro`;
  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <GuideList iconColor="orange" items={t(`${S}.supplies`, { returnObjects: true })} />
      <Text size="sm">{t(`${S}.reversible`)}</Text>
      <Alert color="orange" icon={<IconAlertTriangle size={16} />}>
        {t(`${S}.buttons`)}
      </Alert>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}

// Wiring the drum cable and turning its driver on
export function WtDrumWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.wt-wiring`;
  const pins = useWtPins();
  const configured = useConfigStore(isWtDrumConfigured);

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepUnplug`)}
          <Box my={6} maw={560}>
            <GuidePhoto
              src="/guides/drums/wt_mainboard.jpg"
              alt={t(`${S}.photoCaption`)}
              caption={t(`${S}.photoCaption`)}
            />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepWires`)}
          <Box my={6}>
            <WireTable
              heading={t(`${S}.thConnector`)}
              rows={WT_CONNECTOR.map(({ label, pico }) => ({
                key: label,
                wire: label,
                pin: pico(pins),
              }))}
            />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            kind="worldTourDrum"
            showFound={false}
            label={t(`${S}.addDriverBtn`)}
            activeLabel={t(`${S}.driverAdded`)}
            active={configured}
            onEnable={addWtDrumDriver}
          />
        </List.Item>
        <List.Item>
          {t(`${S}.stepCheck`)}
          <LiveOnly>
            <BrainStatusBadge prefix="guides.wt-drums.check" findBrain={findWtDrum} />
          </LiveOnly>
        </List.Item>
      </LiveSteps>

      <MoreDetail>
        <Text size="sm">{t(`${S}.detailLabels`)}</Text>
        <Text size="sm">{t(`${S}.detailConnector`)}</Text>
      </MoreDetail>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      live
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}

// Whether the Pico sees the drums, shown alongside the test step
export function WtDrumCheck() {
  const { t } = useTranslation();
  const C = 'guides.wt-drums.check';
  return (
    <Stack gap="xs">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <BrainStatusBadge prefix={C} findBrain={findWtDrum} />
      <Text size="sm" fw={600} mt="xs">
        {t('guides.common.tipsTitle')}
      </Text>
      <Text size="xs">{t(`${C}.tipsText`)}</Text>
    </Stack>
  );
}
