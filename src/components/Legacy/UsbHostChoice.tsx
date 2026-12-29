import { useTranslation } from 'react-i18next';
import { Radio, Stack } from '@mantine/core';

// Asks what a Santroller 1 config's USB host is for (see needsUsbHostChoice). Nothing is picked to start
// with, as guessing wrong either loses inputs or adds ones that are never used.
export function UsbHostChoice({
  value,
  onChange,
}: {
  // Whether to import the USB host inputs, undefined until it's answered
  value: boolean | undefined;
  onChange: (usbHostInputs: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Radio.Group
      label={t('legacyImport.usbHost.question')}
      description={t('legacyImport.usbHost.why')}
      value={value === undefined ? null : value ? 'play' : 'auth'}
      onChange={(choice) => onChange(choice === 'play')}
    >
      <Stack gap="xs" mt="xs">
        <Radio
          value="auth"
          label={t('legacyImport.usbHost.auth')}
          description={t('legacyImport.usbHost.authDesc')}
        />
        <Radio
          value="play"
          label={t('legacyImport.usbHost.play')}
          description={t('legacyImport.usbHost.playDesc')}
        />
      </Stack>
    </Radio.Group>
  );
}
