import { IconDownload } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Button, Group } from '@mantine/core';

// The blank firmware, for copying onto a Pico by hand
export function FirmwareDownloads() {
  const { t } = useTranslation();
  return (
    <Group gap="xs">
      {([1, 2] as const).map((pico) => (
        <Button
          key={pico}
          component="a"
          download={`santroller_pico${pico}.uf2`}
          href={`santroller_pico${pico}.uf2?v=${__CONFIGURATOR_COMMIT__}`}
          target="_blank"
          variant="default"
          leftSection={<IconDownload size={16} />}
        >
          {t(`connect.downloadPico${pico}`)}
        </Button>
      ))}
    </Group>
  );
}
