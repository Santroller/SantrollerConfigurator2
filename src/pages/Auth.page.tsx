import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Anchor, Stack, Text } from '@mantine/core';
import { Layout } from '@/components/Layout/Layout';
import {
  exchangeGithubCode,
  parseDesktopCallbackUrl,
} from '@/components/SettingsContext/githubAuth';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';

export function AuthPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const [done, setDone] = useState(false);
  const started = useRef(false);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const desktopCallbackUrl = parseDesktopCallbackUrl(searchParams);

  useEffect(() => {
    if (desktopCallbackUrl) {
      window.location.replace(desktopCallbackUrl);
      return;
    }
    if (started.current) {
      return;
    }
    const auth = localStorage.getItem('login');
    if (!auth || !code) {
      return;
    }
    const login = JSON.parse(auth) as { state?: string; code_challenge?: string };
    if (state !== login.state || !login.code_challenge) {
      return;
    }
    started.current = true;
    localStorage.removeItem('login');
    const exchange = async () => {
      const tokens = await exchangeGithubCode(code, login.code_challenge!);
      localStorage.setItem('auth', JSON.stringify(tokens));
      await useConfigStore.getState().checkLogin();
      setDone(true);
    };
    exchange().catch(console.error);
  }, [code, state, desktopCallbackUrl]);

  if (done) {
    return <Navigate to="/commercial-tool" replace />;
  }
  return (
    <Layout>
      {desktopCallbackUrl && (
        <Stack gap="xs">
          <Text size="sm">{t('commercial.returningToApp')}</Text>
          <Anchor size="sm" href={desktopCallbackUrl}>
            {t('commercial.openAppManually')}
          </Anchor>
        </Stack>
      )}
    </Layout>
  );
}
