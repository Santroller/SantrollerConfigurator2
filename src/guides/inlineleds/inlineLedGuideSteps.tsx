import React from 'react';
import { IconAlertTriangle } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Image, List, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { GuideList } from '../components/GuideList';
import { LiveSteps } from '../components/LiveSteps';
import { PinTable } from '../components/PinTable';
import { StepWorkbench } from '../components/StepWorkbench';
import { IMAGE_ALT } from '../wiringText';
import { InlineLedSchematic } from './InlineLedSchematic';

const P = 'guides.inline-leds.steps.inline-wiring';

// For about 5mA from 3.3V
const RESISTORS = [
  ['red', '270Ω'],
  ['yellow', '220Ω'],
  ['blue', '68Ω'],
] as const;

// The LEDs are switched by the frets themselves, so there's nothing to configure: reading only
export function InlineLedWiringStep() {
  const { t } = useTranslation();

  const guideContent = (
    <Stack gap="md" maw={900}>
      <Text size="sm">{t(`${P}.intro`)}</Text>

      <Title order={4}>{t('guides.common.suppliesTitle')}</Title>
      <GuideList iconColor="pink" items={t(`${P}.supplies`, { returnObjects: true })} />

      <Title order={4}>{t(`${P}.wiringTitle`)}</Title>
      <LiveSteps>
        <List.Item>{t(`${P}.stepFrets`)}</List.Item>
        <List.Item>
          {t(`${P}.stepResistor`)}
          <Box my={6}>
            <PinTable
              headings={[t(`${P}.thColour`), t(`${P}.thResistor`)]}
              rows={RESISTORS.map(([key, value]) => ({
                key,
                cells: [t(`${P}.colours.${key}`), value],
              }))}
            />
          </Box>
          {t(`${P}.resistorNote`)}
        </List.Item>
        <List.Item>
          {t(`${P}.stepPower`)}
          <Alert color="red" variant="light" my={6} icon={<IconAlertTriangle size={16} />}>
            {t(`${P}.powerWarning`)}
          </Alert>
        </List.Item>
        <List.Item>{t(`${P}.stepPin`)}</List.Item>
        <List.Item>{t(`${P}.stepCheck`)}</List.Item>
      </LiveSteps>

      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <Stack gap={4}>
          <Image
            src="/guides/leds/inline-led.jpg"
            radius="md"
            alt={t(`${IMAGE_ALT}.inlineFretLeds`)}
          />
          <Text size="xs" c="dimmed" ta="center">
            {t(`${P}.photoCaption`)}
          </Text>
        </Stack>
        <Stack gap={4}>
          <InlineLedSchematic title={t(`${IMAGE_ALT}.inlineFretLedSchematic`)} />
          <Text size="xs" c="dimmed" ta="center">
            {t(`${P}.schematicCaption`)}
          </Text>
        </Stack>
      </SimpleGrid>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${P}.title`)}
      description={t(`${P}.description`)}
      guideContent={guideContent}
    />
  );
}
