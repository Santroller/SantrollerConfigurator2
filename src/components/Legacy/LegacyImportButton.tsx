import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ButtonProps, FileButton, Group, Modal, Stack } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { useFromSantroller1 } from '@/guides/setup/fromSantroller1';
import { LEGACY_CONFIG_ACCEPT, needsUsbHostChoice } from './importLegacyConfig';
import { UsbHostChoice } from './UsbHostChoice';

// Picks Santroller 1 configs and imports them, first asking what the USB host is for if one of them
// leaves that open
export function LegacyImportButton(props: ButtonProps) {
  const { t } = useTranslation();
  const importLegacyConfig = useConfigStore((state) => state.importLegacyConfig);
  const [files, setFiles] = useState<File[]>([]);
  const [asking, setAsking] = useState(false);
  const [usbHostInputs, setUsbHostInputs] = useState<boolean>();
  // Without this, picking the same file again after cancelling does nothing
  const resetRef = useRef<() => void>(null);

  const pick = async (picked: File[]) => {
    resetRef.current?.();
    if (picked.length) {
      useFromSantroller1.getState().setFromSantroller1(true);
    }
    let ask = false;
    try {
      const contents = await Promise.all(picked.map((file) => file.arrayBuffer()));
      ask = contents.some((data) => needsUsbHostChoice(new Uint8Array(data)));
    } catch {
      // Importing reports files that can't be read
    }
    if (!ask) {
      await importLegacyConfig(picked);
      return;
    }
    setFiles(picked);
    setUsbHostInputs(undefined);
    setAsking(true);
  };

  return (
    <>
      <FileButton
        disabled={props.disabled}
        onChange={(picked) => void pick(picked)}
        accept={LEGACY_CONFIG_ACCEPT}
        resetRef={resetRef}
        multiple
      >
        {(buttonProps) => (
          <Button {...buttonProps} {...props}>
            {t('connect.importLegacy')}
          </Button>
        )}
      </FileButton>
      <Modal
        opened={asking}
        onClose={() => setAsking(false)}
        title={t('connect.importLegacy')}
        centered
      >
        <Stack gap="md">
          <UsbHostChoice value={usbHostInputs} onChange={setUsbHostInputs} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setAsking(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              disabled={usbHostInputs === undefined || props.disabled}
              onClick={() => {
                setAsking(false);
                void importLegacyConfig(files, { usbHostInputs });
              }}
            >
              {t('legacyImport.usbHost.import')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
