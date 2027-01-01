import { useTranslation } from 'react-i18next';
import { Stack, Text, Title } from '@mantine/core';
import { DeviceIdentitySettings } from '@/components/Inputs/DeviceNameSetting';
import { InactivitySettings } from '@/components/Inputs/InactivitySettings';
import { XboxOneLegacyAdapterSetting } from '@/components/Inputs/XboxOneLegacyAdapterSetting';
import { RequireDevice } from '@/components/RequireDevice/RequireDevice';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <Title order={2} size="h4" mb="sm">
        {title}
      </Title>
      {children}
    </div>
  );
}

// Settings for the whole controller, whichever profile is in use
export function ControllerPage() {
  const { t } = useTranslation();
  // Sellers name the controller on the commercial tool's page instead
  const commercialTool = useConfigStore((state) => state.seller || !!state.toolInfo);
  return (
    <RequireDevice>
      <Stack gap="xl" maw={720}>
        <div>
          <Title order={1} size="h2">
            {t('controllerSettings.title')}
          </Title>
          <Text size="sm" c="dimmed">
            {t('controllerSettings.description')}
          </Text>
        </div>
        {!commercialTool && (
          <Section title={t('controllerSettings.identity')}>
            <DeviceIdentitySettings />
          </Section>
        )}
        <Section title={t('controllerSettings.xboxOne')}>
          <XboxOneLegacyAdapterSetting />
        </Section>
        <Section title={t('controllerSettings.inactivity')}>
          <InactivitySettings />
        </Section>
      </Stack>
    </RequireDevice>
  );
}
