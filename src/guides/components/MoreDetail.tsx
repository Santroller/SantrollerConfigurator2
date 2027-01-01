import { useTranslation } from 'react-i18next';
import { Accordion, Stack, Text } from '@mantine/core';

// Background for a step, closed until it's wanted so the step itself is just what to do
export function MoreDetail({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    // Reading it doesn't need a controller, so it stays usable on a gated page
    <Accordion variant="contained" radius="md" data-guide-choice>
      <Accordion.Item value="detail">
        <Accordion.Control>
          <Text size="sm" fw={600}>
            {t('guides.common.moreDetail')}
          </Text>
        </Accordion.Control>
        <Accordion.Panel>
          <Stack gap="xs">{children}</Stack>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
