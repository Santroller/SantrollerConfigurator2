import { useMemo, useRef, useState } from 'react';
import { IconAlertTriangle, IconExclamationCircle } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Button,
  Checkbox,
  FileButton,
  Group,
  List,
  Modal,
  Radio,
  Space,
  Stack,
  Text,
} from '@mantine/core';
import { getDeviceName } from '@/components/Devices/deviceRegistry';
import { alreadyHasPinned, mergeProfiles } from '@/components/SettingsContext/mergeProfiles';
import {
  ConfigFile,
  readConfigFile,
  useConfigStore,
} from '@/components/SettingsContext/SettingsContext';

type Mode = 'replace' | 'merge';

// Loads an exported config, either in place of the current one or by adding some of its profiles to
// it. Without a current config to add to (canMerge), it just replaces it.
export function LoadConfigButton({
  disabled,
  canMerge,
}: {
  disabled?: boolean;
  canMerge: boolean;
}) {
  const { t } = useTranslation();
  const loadConfig = useConfigStore((state) => state.loadConfig);
  const [file, setFile] = useState<File>();
  const [contents, setContents] = useState<ConfigFile>();
  const [failed, setFailed] = useState(false);
  // Without this, picking the same file again after cancelling does nothing
  const resetRef = useRef<() => void>(null);

  const pick = async (picked: File | null) => {
    resetRef.current?.();
    if (!picked) {
      return;
    }
    setFailed(false);
    try {
      const read = await readConfigFile(picked);
      if (!canMerge || !read.config.profiles.length) {
        loadConfig(picked);
        return;
      }
      setFile(picked);
      setContents(read);
    } catch (e) {
      console.log(e);
      setFailed(true);
    }
  };
  const close = () => setContents(undefined);

  return (
    <>
      <FileButton
        disabled={disabled}
        onChange={(picked) => void pick(picked)}
        accept="application/json"
        resetRef={resetRef}
      >
        {(props) => (
          <Button disabled={disabled} {...props}>
            {t('connect.load')}
          </Button>
        )}
      </FileButton>
      {failed && (
        <>
          <Space h="xs" />
          <Alert
            variant="light"
            color="red"
            icon={<IconExclamationCircle />}
            withCloseButton
            onClose={() => setFailed(false)}
          >
            {t('connect.loadConfig.failed')}
          </Alert>
        </>
      )}
      <Modal opened={!!contents} onClose={close} title={t('connect.load')} centered>
        {file && contents && (
          <LoadConfigOptions file={file} contents={contents} disabled={disabled} onClose={close} />
        )}
      </Modal>
    </>
  );
}

function LoadConfigOptions({
  file,
  contents,
  disabled,
  onClose,
}: {
  file: File;
  contents: ConfigFile;
  disabled?: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const loadConfig = useConfigStore((state) => state.loadConfig);
  const addProfilesFromConfig = useConfigStore((state) => state.addProfilesFromConfig);
  const existing = useConfigStore((state) => state.config.profiles);
  const [mode, setMode] = useState<Mode>('replace');
  const options = contents.config.profiles.map((profile, idx) => ({
    value: String(idx),
    label: `${idx + 1}. ${profile.opts?.name || t('profileDefaults.name')}`,
    taken: alreadyHasPinned(existing ?? [], profile),
  }));
  const [picked, setPicked] = useState(() => options.filter((x) => !x.taken).map((x) => x.value));
  const merge = useMemo(() => {
    if (mode !== 'merge') {
      return undefined;
    }
    // Only read when what's picked changes, as the devices' live state updates all the time
    const { deviceStatus, guiDevices } = useConfigStore.getState();
    return mergeProfiles(
      { profiles: existing ?? [], devices: deviceStatus, guiDevices },
      contents.config,
      picked.map(Number)
    );
  }, [mode, existing, contents, picked]);
  const deviceList = (key: string, devices: string[] | undefined) =>
    !!devices?.length && (
      <Text size="sm" c="dimmed">
        {t(key, { devices: devices.join(', ') })}
      </Text>
    );

  return (
    <Stack gap="md">
      <Radio.Group value={mode} onChange={(value) => setMode(value as Mode)}>
        <Stack gap="sm">
          <Radio
            value="replace"
            label={t('connect.loadConfig.replace')}
            description={t('connect.loadConfig.replaceDesc')}
          />
          <Radio
            value="merge"
            label={t('connect.loadConfig.merge')}
            description={t('connect.loadConfig.mergeDesc')}
          />
        </Stack>
      </Radio.Group>
      {mode === 'merge' && (
        <>
          <Checkbox.Group
            label={t('connect.loadConfig.profiles')}
            value={picked}
            onChange={setPicked}
          >
            <Stack gap="xs" mt="xs">
              {options.map(({ value, label, taken }) => (
                <Checkbox
                  key={value}
                  value={value}
                  label={label}
                  disabled={taken}
                  description={taken ? t('connect.loadConfig.alreadyHasOne') : undefined}
                />
              ))}
            </Stack>
          </Checkbox.Group>
          {picked.length > 0 && (
            <>
              {deviceList(
                'connect.loadConfig.adding',
                merge?.addedDevices.map(({ device, type }) => getDeviceName(type, device))
              )}
              {deviceList('connect.loadConfig.kept', merge?.keptDevices)}
              {deviceList('connect.loadConfig.skipped', merge?.skippedDevices)}
              {!!merge?.pinClashes.length && (
                <Alert
                  variant="light"
                  color="yellow"
                  title={t('connect.loadConfig.clashTitle')}
                  icon={<IconAlertTriangle />}
                >
                  {t('connect.loadConfig.clash')}
                  <List size="sm" mt="xs">
                    {merge.pinClashes.map(({ pin, device }) => (
                      <List.Item key={`${pin}:${device}`}>
                        {t('connect.loadConfig.clashPin', { pin, device })}
                      </List.Item>
                    ))}
                  </List>
                </Alert>
              )}
            </>
          )}
        </>
      )}
      <Group justify="flex-end">
        <Button variant="default" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          disabled={disabled || (mode === 'merge' && !picked.length)}
          onClick={() => {
            if (mode === 'merge') {
              addProfilesFromConfig(contents, picked.map(Number));
            } else {
              loadConfig(file);
            }
            onClose();
          }}
        >
          {mode === 'merge'
            ? t('connect.loadConfig.confirmMerge', { count: picked.length })
            : t('connect.loadConfig.confirmReplace')}
        </Button>
      </Group>
    </Stack>
  );
}
