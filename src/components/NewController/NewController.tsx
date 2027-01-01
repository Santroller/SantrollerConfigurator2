import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Anchor, Divider, Paper, Stack, Text, Title } from '@mantine/core';
import { MigrateChooser, MigrateOffers } from '@/components/Migrate/MigratePrompt';
import { useMigrate } from '@/components/Migrate/migrateStore';
import { WebUsbConfigDevice } from '@/components/SettingsContext/WebUsbConfigDevice';
import { FirmwareDownloads } from './FirmwareDownloads';

// Getting Santroller 2 onto a board that doesn't have it: copied over by hand, or installed from here
// where that works. The buttons for installing come last, after what to do to get there. Needs a
// MigratePrompt on the page, which watches for Picos.
export function NewController() {
  const { t } = useTranslation();
  const backend = useMigrate((state) => state.backend);
  const N = 'connect.newController';
  // How a controller still running Santroller 1 is found here. Where WebUSB is used for Santroller 2
  // too, the connect button finds both.
  const santroller1 = !backend
    ? 'unsupported'
    : backend.seesEverything
      ? 'automatic'
      : WebUsbConfigDevice.isSupported()
        ? 'connect'
        : 'choose';
  return (
    <Paper withBorder radius="md" p="md" maw={720}>
      <Stack gap="md">
        <div>
          <Title order={2} size="h4">
            {t(`${N}.title`)}
          </Title>
          <Text size="sm" c="dimmed">
            {t(`${N}.description`)}
          </Text>
        </div>
        {/* The desktop app finds Picos by itself, and offers to install it once one is */}
        {backend?.seesEverything && (
          <Text size="sm">
            <Trans i18nKey={`${N}.automatic`} components={{ strong: <strong /> }} />
          </Text>
        )}
        <Stack gap="xs">
          <Title order={3} size="h5">
            {t(backend?.seesEverything ? `${N}.manualInstead` : `${N}.manual`)}
          </Title>
          <Text size="sm">
            <Trans i18nKey="connect.newController.copy" components={{ strong: <strong /> }} />
          </Text>
          <FirmwareDownloads />
          <Text size="sm">{t(`${N}.next`)}</Text>
        </Stack>
        <Text size="xs" c="dimmed">
          {t(`${N}.seller`)}
        </Text>
        <Divider />
        <Stack gap="xs">
          <Title order={3} size="h5">
            {t('connect.newController.santroller1.title')}
          </Title>
          <Text size="sm">{t(`${N}.santroller1.${santroller1}`)}</Text>
          <Text size="sm">{t(`${N}.santroller1.byHand`)}</Text>
          <Anchor component={Link} to="/guides/using-santroller?step=santroller1" size="sm">
            {t(`${N}.santroller1.changes`)}
          </Anchor>
          <Text size="xs" c="dimmed">
            <Trans
              i18nKey={`${N}.santroller1.avr`}
              components={{
                legacyLink: (
                  <Anchor
                    href="https://legacy.santroller.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    inherit
                  />
                ),
              }}
            />
          </Text>
        </Stack>
        {/* Choosing a Pico swaps the first for the second, so they share a spot */}
        <MigrateChooser />
        <MigrateOffers />
        <Anchor component={Link} to="/guides/using-santroller?step=help" size="sm">
          {t(`${N}.help`)}
        </Anchor>
      </Stack>
    </Paper>
  );
}
