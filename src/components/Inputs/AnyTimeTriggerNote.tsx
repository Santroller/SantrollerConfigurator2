import { useTranslation } from 'react-i18next';
import { Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { missesControllerInUse } from './anyTimeTrigger';

export function AnyTimeTriggerNote({
  trigger,
  profileIdx,
}: {
  trigger: proto.IInputActivationTrigger | null | undefined;
  profileIdx: number;
}) {
  const { t } = useTranslation();
  const show = useConfigStore(
    (state) => !!trigger && missesControllerInUse(trigger, profileIdx, state.config.profiles)
  );
  return show ? (
    <Text size="sm" c="dimmed">
      {t('assignments.trigger.anytime_controller_in_use')}
    </Text>
  ) : null;
}
