import { IconArrowDown } from '@tabler/icons-react';
import { Trans, useTranslation } from 'react-i18next';
import { Badge, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { StepWorkbench } from '../components/StepWorkbench';
import { useStepText } from '../setup/setupGuideSteps';
import { GuideStepProps } from '../types';

const K = 'profilesExplained';
const strong = { strong: <strong /> };

// The sidebar order example, top first
const ORDER_EXAMPLE = ['festival', 'guitar'] as const;
const ISSUES = ['neverUsed', 'holdButton', 'twoControllers'] as const;

// Which profile is used when more than one could be, and what goes wrong when they're in the wrong
// order. The Profiles page links here from its warnings.
export function ProfileOrderStep(props: GuideStepProps) {
  const { t } = useTranslation();

  const guideContent = (
    <Stack gap="xl">
      <Stack gap="sm">
        <Text size="sm">
          <Trans i18nKey={`${K}.order.body`} components={strong} />
        </Text>
        <Stack gap={4} maw={360}>
          {ORDER_EXAMPLE.map((key, i) => (
            <Stack key={key} gap={4} align="center">
              {i > 0 && <IconArrowDown size={16} color="var(--mantine-color-dimmed)" />}
              <Paper withBorder radius="md" p="sm" w="100%">
                <Group justify="space-between" wrap="nowrap">
                  <Text fw={600}>{t(`${K}.order.example.${key}.name`)}</Text>
                  <Badge variant="light" color="gray">
                    {i + 1}
                  </Badge>
                </Group>
                <Text size="sm" c="dimmed">
                  {t(`${K}.order.example.${key}.rule`)}
                </Text>
              </Paper>
            </Stack>
          ))}
        </Stack>
        <Text size="sm" c="dimmed">
          {t(`${K}.order.caption`)}
        </Text>
      </Stack>

      <Stack gap="sm">
        <Title order={3} size="h4">
          {t(`${K}.issues.title`)}
        </Title>
        {ISSUES.map((key) => (
          <Paper key={key} withBorder radius="md" p="md">
            <Text fw={600}>{t(`${K}.issues.${key}.problem`)}</Text>
            <Text size="sm" mt={4}>
              <Trans i18nKey={`${K}.issues.${key}.fix`} components={strong} />
            </Text>
          </Paper>
        ))}
      </Stack>
    </Stack>
  );

  return (
    <StepWorkbench
      {...props}
      {...useStepText('order', 'using-santroller')}
      guideContent={guideContent}
    />
  );
}
