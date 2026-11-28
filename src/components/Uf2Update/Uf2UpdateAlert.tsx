import { useEffect } from 'react';
import { IconExclamationCircle } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Group, Space } from '@mantine/core';
import { canReflash, useMigrate } from '@/components/Migrate/migrateStore';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';

// Firmware too old to update over OTA (see needsUf2BeforeOta) has to be reflashed from a UF2 once. The UF2
// carries the bootloader and the radio firmware too. A board whose flash chip is too small for OTA
// (flashTooSmall) is updated from a UF2 every time instead. Where the configurator can flash the controller
// itself (the desktop app, or WebUSB except for an RP2040 on Windows) it offers to do the whole thing, with
// the downloads kept as a fallback; otherwise there are only the downloads.
export function Uf2UpdateAlert({ flashTooSmall = false }: { flashTooSmall?: boolean }) {
  const { t } = useTranslation();
  const watch = useMigrate((state) => state.watch);
  const updateConnected = useMigrate((state) => state.updateConnected);
  const busy = useMigrate((state) => state.flow.step !== 'idle');
  const backend = useMigrate((state) => state.backend);
  const automatic = useConfigStore((state) => canReflash(backend, state.hidDevice, state.type));

  useEffect(() => {
    watch();
  }, [watch]);

  const downloadVariant = automatic ? 'default' : 'filled';
  return (
    <Alert
      variant="light"
      color="yellow"
      title={t('connect.uf2RequiredTitle')}
      icon={<IconExclamationCircle />}
    >
      {automatic
        ? t(flashTooSmall ? 'connect.uf2RequiredFlashTooSmallAuto' : 'connect.uf2RequiredAuto')
        : t(flashTooSmall ? 'connect.uf2RequiredFlashTooSmall' : 'connect.uf2Required')}
      <Space h="md" />
      <Group>
        {automatic && (
          <Button disabled={busy} onClick={() => void updateConnected()}>
            {t('connect.uf2UpdateNow')}
          </Button>
        )}
        <Button
          component="a"
          variant={downloadVariant}
          download="santroller_pico1.uf2"
          href={`santroller_pico1.uf2?v=${__CONFIGURATOR_COMMIT__}`}
          target="_blank"
        >
          {t('connect.downloadPico1')}
        </Button>
        <Button
          component="a"
          variant={downloadVariant}
          download="santroller_pico2.uf2"
          href={`santroller_pico2.uf2?v=${__CONFIGURATOR_COMMIT__}`}
          target="_blank"
        >
          {t('connect.downloadPico2')}
        </Button>
      </Group>
    </Alert>
  );
}
