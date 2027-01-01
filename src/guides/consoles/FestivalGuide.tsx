import { useTranslation } from 'react-i18next';
import { List, Stack, Text, Title } from '@mantine/core';
import { Rich, RichItems } from './guideText';

const K = 'guides.fortnite-festival';

// Playing with a keyboard profile, which consoles don't ask to authenticate
export function FestivalConsoleStep() {
  const { t } = useTranslation();
  const S = `${K}.console`;
  return (
    <Stack gap="md" maw={900}>
      <Text size="sm">
        <Rich i18nKey={`${S}.intro`} />
      </Text>
      <List type="ordered" size="sm" spacing="xs">
        <RichItems i18nKey={`${S}.steps`} />
      </List>
      <Title order={3} size="h5">
        {t(`${S}.keysTitle`)}
      </Title>
      <Text size="sm">{t(`${S}.keysIntro`)}</Text>
      <List size="sm" spacing="xs">
        <RichItems i18nKey={`${S}.keys`} />
      </List>
      <Text size="sm">
        <Rich i18nKey={`${S}.navigation`} />
      </Text>
    </Stack>
  );
}

export function FestivalPcStep() {
  const { t } = useTranslation();
  const S = `${K}.pc`;
  return (
    <Stack gap="md" maw={900}>
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <List type="ordered" size="sm" spacing="xs">
        <RichItems i18nKey={`${S}.steps`} />
      </List>
      <Title order={3} size="h5">
        {t(`${S}.moreTitle`)}
      </Title>
      <List size="sm" spacing="xs">
        <RichItems i18nKey={`${S}.more`} />
      </List>
    </Stack>
  );
}
