import { useTranslation } from 'react-i18next';
import { Alert, Stack, Text, Title } from '@mantine/core';
import { GuideList } from '../components/GuideList';
import { StepWorkbench } from '../components/StepWorkbench';
import { InputBehaviorKind, InputBehaviorPreview } from './InputBehaviorPreview';

function InputBehaviorStep({ kind }: { kind: 'intro' | InputBehaviorKind }) {
  const { t } = useTranslation();
  const key = `guides.input-behavior.steps.${kind}`;
  return (
    <StepWorkbench
      guideContent={
        <Stack gap="md">
          <Text size="sm">{t(`${key}.intro`)}</Text>
          <Title order={3} size="h5">
            {t('guides.input-behavior.setupTitle')}
          </Title>
          <GuideList type="ordered" items={t(`${key}.instructions`, { returnObjects: true })} />
          <Alert color="blue" title={t('guides.input-behavior.exampleTitle')}>
            {t(`${key}.example`)}
          </Alert>
          {kind !== 'intro' && <InputBehaviorPreview kind={kind} />}
          <Title order={3} size="h5">
            {t('guides.input-behavior.verifyTitle')}
          </Title>
          <GuideList items={t(`${key}.checks`, { returnObjects: true })} boldAllIfNoColon={false} />
          <Text size="sm" c="dimmed">
            {t(`${key}.note`)}
          </Text>
        </Stack>
      }
    />
  );
}

// Above the sections on the guide's own page. In a pop-up, what's around it saves in its own way.
export function InputBehaviorHeader() {
  const { t } = useTranslation();
  return (
    <Text size="sm" mb="md">
      {t('guides.input-behavior.save')}
    </Text>
  );
}

export function InputBehaviorIntroStep() {
  return <InputBehaviorStep kind="intro" />;
}

export function CyclingInputStep() {
  return <InputBehaviorStep kind="cycling" />;
}

export function ToggleInputStep() {
  return <InputBehaviorStep kind="toggle" />;
}

export function HeldInputStep() {
  return <InputBehaviorStep kind="held" />;
}
