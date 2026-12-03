import { useState } from 'react';
import { IconExclamationCircle, IconUpload } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Group, List, Loader, Space, Text, TextInput } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { DeviceIdentitySettings } from '@/components/Inputs/DeviceNameSetting';
import { Layout } from '@/components/Layout/Layout';
import { LegacySellerImportModal } from '@/components/Legacy/LegacySellerImportModal';
import { translateLegacyWarning } from '@/components/Legacy/warnings';
import { SellerImageUpload } from '@/components/SettingsContext/SellerImageUpload';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { Uf2BuildError, Uf2BuildErrorCode } from '@/components/SettingsContext/uf2Layout';
import { webHidUsable, WebUsbConfigDevice } from '@/components/SettingsContext/WebUsbConfigDevice';

export function CommercialToolPage() {
  const connect = useConfigStore((state) => state.connect);
  const setSellerToolName = useConfigStore((state) => state.setSellerToolName);
  const setSellerToolLogo = useConfigStore((state) => state.setSellerToolLogo);
  const setSellerToolFavicon = useConfigStore((state) => state.setSellerToolFavicon);
  const buildUf2 = useConfigStore((state) => state.buildUf2);
  const connected = useConfigStore((state) => state.connected);
  const updating = useConfigStore((state) => state.updating);
  const hung = useConfigStore((state) => state.hung);
  const configLoadError = useConfigStore((state) => state.configLoadError);
  const legacyImportWarnings = useConfigStore((state) => state.legacyImportWarnings);
  const clearLegacyImportWarnings = useConfigStore((state) => state.clearLegacyImportWarnings);
  const simpleMode = useConfigStore((state) => state.simpleMode);
  const toolInfo = useConfigStore((state) => state.toolInfo);
  const setSimpleMode = useConfigStore((state) => state.setSimpleMode);
  const { t } = useTranslation();
  const [uf2Error, setUf2Error] = useState<Uf2BuildErrorCode | 'unknown' | null>(null);
  const [importModalOpened, { open: openImportModal, close: closeImportModal }] =
    useDisclosure(false);
  const noConfig = hung || !!configLoadError;
  const onBuildUf2 = async (pico2: boolean) => {
    setUf2Error(null);
    try {
      await buildUf2(pico2);
    } catch (e) {
      setUf2Error(e instanceof Uf2BuildError ? e.code : 'unknown');
    }
  };
  const login = useConfigStore((state) => state.login);
  const cancelLogin = useConfigStore((state) => state.cancelLogin);
  const loggingIn = useConfigStore((state) => state.loggingIn);
  const loginError = useConfigStore((state) => state.loginError);
  const seller = useConfigStore((state) => state.seller);
  const sellerCheck = useConfigStore((state) => state.sellerCheck);
  const loggedIn = localStorage.getItem('auth') !== null;
  if (!seller) {
    if (loggedIn && !sellerCheck && !loggingIn) {
      return (
        <Layout>
          <Group gap="sm">
            <Loader size="sm" />
            <Text size="sm">{t('commercial.checkingLogin')}</Text>
          </Group>
        </Layout>
      );
    }
    return (
      <Layout>
        <Alert
          variant="light"
          color="red"
          title={t('commercial.invalid')}
          icon={<IconExclamationCircle />}
        >
          {sellerCheck && loggedIn ? t('commercial.incorrectAccount') : t('commercial.notLoggedIn')}
        </Alert>
        {loginError && (
          <>
            <Space h="md" />
            <Alert
              variant="light"
              color="red"
              title={t('commercial.loginErrorTitle')}
              icon={<IconExclamationCircle />}
            >
              {loginError}
            </Alert>
          </>
        )}
        <Space h="md" />
        <Group gap="sm">
          <Button loading={loggingIn} onClick={login}>
            {t('commercial.login')}
          </Button>
          {loggingIn && (
            <Button variant="default" onClick={cancelLogin}>
              {t('common.cancel')}
            </Button>
          )}
        </Group>
        {loggingIn && (
          <>
            <Space h="xs" />
            <Text size="sm" c="dimmed">
              {t('commercial.finishInBrowser')}
            </Text>
          </>
        )}
      </Layout>
    );
  }
  return (
    <>
      <Layout>
        {!connected && (
          <Alert
            variant="light"
            color="red"
            title={t('commercial.requiredDevice.title')}
            icon={<IconExclamationCircle />}
          >
            {t('commercial.requiredDevice.description')}
          </Alert>
        )}
        {(webHidUsable() || WebUsbConfigDevice.isSupported()) && !connected && (
          <>
            <Space h="md" />
            <Button disabled={updating} onClick={connect}>
              {t('connect.connect')}
            </Button>
          </>
        )}
        {connected && (
          <>
            <Space h="md" />
            {simpleMode ? (
              <Button onClick={() => setSimpleMode(false)}>{t('commercial.showFull')}</Button>
            ) : (
              <Button onClick={() => setSimpleMode(true)}>{t('commercial.showCustomer')}</Button>
            )}
            <Space h="md" />
            <Button disabled={updating} onClick={() => onBuildUf2(false)}>
              {t('commercial.buildUf2Pico')}
            </Button>
            <Space h="md" />
            <Button disabled={updating} onClick={() => onBuildUf2(true)}>
              {t('commercial.buildUf2Pico2')}
            </Button>
            <Space h="md" />
            <Button
              disabled={updating || noConfig}
              leftSection={<IconUpload size={16} />}
              onClick={openImportModal}
            >
              {t('commercial.importBuilder.button')}
            </Button>
            <LegacySellerImportModal opened={importModalOpened} onClose={closeImportModal} />
            {legacyImportWarnings.length > 0 && (
              <>
                <Space h="md" />
                <Alert
                  variant="light"
                  color="yellow"
                  title={t('connect.legacyImportTitle')}
                  icon={<IconExclamationCircle />}
                  withCloseButton
                  closeButtonLabel={t('connect.legacyImportDismiss')}
                  onClose={clearLegacyImportWarnings}
                >
                  <List size="sm">
                    {legacyImportWarnings
                      .map((warning) => translateLegacyWarning(t, warning))
                      .map((warning) => (
                        <List.Item key={warning}>{warning}</List.Item>
                      ))}
                  </List>
                </Alert>
              </>
            )}
            {uf2Error && (
              <>
                <Space h="md" />
                <Alert
                  variant="light"
                  color="red"
                  title={t('commercial.buildUf2Error.title')}
                  icon={<IconExclamationCircle />}
                >
                  {t(`commercial.buildUf2Error.${uf2Error}`)}
                </Alert>
              </>
            )}
            <Space h="md" />
            <DeviceIdentitySettings commercial />
            <Space h="md" />
            <TextInput
              label={t('commercial.toolName')}
              value={toolInfo?.name ?? ''}
              onChange={(event) => setSellerToolName(event.currentTarget.value)}
            />
            <Space h="md" />
            <SellerImageUpload
              disabled={updating}
              image={toolInfo?.logo}
              label={t('commercial.toolLogo')}
              errorTitle={t('commercial.toolLogoError')}
              previewWidth={200}
              onUpload={setSellerToolLogo}
            />
            <Space h="md" />
            <SellerImageUpload
              disabled={updating}
              image={toolInfo?.favicon}
              label={t('commercial.toolFavicon')}
              errorTitle={t('commercial.toolFaviconError')}
              previewWidth={32}
              onUpload={setSellerToolFavicon}
            />
          </>
        )}
      </Layout>
    </>
  );
}
