import { IconCheck } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Group, Stack, Text } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { useGuideLive } from '../components/LiveInputs';
import {
  canUseHomeCombo,
  GUITAR_TARGETS,
  isHomeComboConfigured,
  isTargetPressed,
  removeHomeCombo,
  setHomeCombo,
} from './guitarMappingUtils';

const S = 'guides.direct-pico-guitar.steps.nav';

// Sets Start + Select up as Home, for a guitar without a Home button of its own
export function HomeCombo() {
  const { t } = useTranslation();
  const live = useGuideLive();
  const ready = useConfigStore(canUseHomeCombo);
  const active = useConfigStore(isHomeComboConfigured);
  const pressed = useConfigStore((state) => isTargetPressed(state, GUITAR_TARGETS.GUIDE));

  if (live && active) {
    return (
      <Stack gap="xs">
        <Group gap="xs">
          <Badge
            color="teal"
            variant={pressed ? 'filled' : 'light'}
            leftSection={<IconCheck size={12} />}
          >
            {pressed ? t(`${S}.comboPressed`) : t(`${S}.comboActive`)}
          </Badge>
          <Button size="compact-xs" variant="subtle" color="gray" onClick={removeHomeCombo}>
            {t(`${S}.comboRemove`)}
          </Button>
        </Group>
        <Text size="xs" c="dimmed">
          {t(`${S}.comboTest`)}
        </Text>
      </Stack>
    );
  }
  return (
    <Stack gap="xs" align="flex-start">
      <Button size="sm" onClick={setHomeCombo} disabled={!live || !ready}>
        {t(`${S}.comboBtn`)}
      </Button>
      {live && !ready && (
        <Text size="xs" c="dimmed">
          {t(`${S}.comboNeedsPins`)}
        </Text>
      )}
    </Stack>
  );
}
