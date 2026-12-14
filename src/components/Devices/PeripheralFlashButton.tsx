import { useEffect, useRef, useState } from 'react';
import { IconBolt, IconCheck } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Progress, Stack, Text } from '@mantine/core';
import { getMigrateBackend, MigrateBackend } from '@/components/Migrate/backend';
import { Chip } from '@/components/Migrate/santroller1';
import { buildPeripheralUf2, PeripheralBootPins } from './peripheralUf2';

// How often the desktop app checks for the bootloader's drive once it has to be mounted by hand
const MOUNT_RETRY_MS = 1000;

type FlashState =
  | { step: 'idle' }
  | { step: 'flashing'; progress?: number }
  // The desktop app couldn't write over USB, and waits for the drive to be mounted
  | { step: 'needsMount' }
  | { step: 'done' }
  | { step: 'noPico' }
  | { step: 'failed'; error: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Flashes the peripheral UF2 straight onto a secondary Pico waiting in its bootloader, where this
 * configurator can (the desktop app, or WebUSB except for a Pico 1 on Windows). Shows nothing where
 * it can't, leaving the download.
 */
export function PeripheralFlashButton({
  pins,
  disabled,
}: {
  pins: PeripheralBootPins & { pico2: boolean };
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [backend, setBackend] = useState<MigrateBackend | null>(null);
  const [state, setState] = useState<FlashState>({ step: 'idle' });
  // Bumped to drop a flash still waiting on the drive when this goes away
  const run = useRef(0);
  const chip: Chip = pins.pico2 ? 'rp2350' : 'rp2040';

  useEffect(() => {
    let active = true;
    void getMigrateBackend().then((found) => active && setBackend(found));
    return () => {
      active = false;
      run.current++;
    };
  }, []);

  // A different chip or pins is a different UF2, so whatever happened before no longer applies
  useEffect(() => {
    run.current++;
    setState({ step: 'idle' });
  }, [chip, pins.sda, pins.scl, pins.idPin]);

  if (!backend?.canFlash(chip)) {
    return null;
  }

  const flash = async () => {
    const current = ++run.current;
    const live = () => run.current === current;
    // The website only sees a Pico once it's picked, which has to come straight from the click
    if (!backend.seesEverything) {
      if (!(await backend.request(chip)) || !live()) {
        return;
      }
    }
    if (!(await backend.scan()).bootsel.some((found) => found.chip === chip)) {
      if (live()) {
        setState({ step: 'noPico' });
      }
      return;
    }
    setState({ step: 'flashing' });
    try {
      const uf2 = await buildPeripheralUf2(pins);
      const onProgress = (progress: number) => live() && setState({ step: 'flashing', progress });
      let result = await backend.flash(chip, uf2, false, onProgress);
      while (result.result === 'needsMount') {
        if (!live()) {
          return;
        }
        setState({ step: 'needsMount' });
        await sleep(MOUNT_RETRY_MS);
        if (!live()) {
          return;
        }
        result = await backend.flash(chip, uf2, true, onProgress);
      }
      if (!live()) {
        return;
      }
      setState(
        result.result === 'manual' ? { step: 'failed', error: result.error } : { step: 'done' }
      );
    } catch (e) {
      if (live()) {
        setState({ step: 'failed', error: String(e) });
      }
    }
  };

  const busy = state.step === 'flashing' || state.step === 'needsMount';

  return (
    <Stack gap="xs">
      <Text size="xs" c="dimmed">
        {t('peripherals.flash_direct_desc')}
      </Text>
      <Button
        color="teal"
        variant="light"
        leftSection={<IconBolt size={16} />}
        onClick={() => void flash()}
        loading={busy}
        disabled={disabled}
      >
        {t('peripherals.flash_direct')}
      </Button>
      {state.step === 'flashing' && state.progress !== undefined && (
        <Progress value={state.progress * 100} animated />
      )}
      {state.step === 'needsMount' && (
        <Alert color="yellow" variant="light">
          <Text size="sm">{t('peripherals.flash_direct_mount')}</Text>
        </Alert>
      )}
      {state.step === 'noPico' && (
        <Alert color="yellow" variant="light">
          <Text size="sm">{t(`peripherals.flash_direct_no_pico.${chip}`)}</Text>
        </Alert>
      )}
      {state.step === 'failed' && (
        <Alert color="red" variant="light">
          <Text size="sm">{t('peripherals.flash_direct_failed', { error: state.error })}</Text>
        </Alert>
      )}
      {state.step === 'done' && (
        <Alert color="teal" variant="light" icon={<IconCheck size={16} />}>
          <Text size="sm">{t('peripherals.flash_direct_done')}</Text>
        </Alert>
      )}
    </Stack>
  );
}
