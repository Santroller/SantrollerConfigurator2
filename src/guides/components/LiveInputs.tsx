import { IconCheck, IconPlugConnected } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Accordion, Badge, Box, Button, Group, SimpleGrid, Stack, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import {
  getTargetPin,
  PinMappingTarget,
  setTargetPin,
  useTargetPin,
} from '../guitar/guitarMappingUtils';
import { GuideDeviceEditor } from './GuideDeviceEditor';
import { InputTestRow } from './InputTestRow';
import { useGuideDeviceGated } from './StepActions';

// Whether a step's instructions can have working controls in them
export function useGuideLive() {
  const connected = useConfigStore((state) => state.connected);
  return !useGuideDeviceGated() && connected;
}

export interface LivePin {
  label: string;
  target: PinMappingTarget;
  color: string;
  // The pin the guide suggests for it, if it does
  pin?: number;
  analog?: boolean;
}

function PinBadge({ label, target, color, pin }: LivePin) {
  const connected = useConfigStore((state) => state.connected);
  const mapped = useTargetPin(target, pin ?? -1);
  // With a controller connected these only show while its profile isn't the guide's
  const shown = connected ? pin : mapped;
  if (shown === undefined || shown < 0) {
    return null;
  }
  return (
    <Badge color={color}>
      {label}: GP{shown}
    </Badge>
  );
}

/**
 * The pins a step solders things to, in the step itself: which is which, and with a controller
 * connected, picking each one's pin and seeing it light up.
 */
export function LivePins({
  pins,
  hint = true,
  badges = true,
}: {
  pins: LivePin[];
  // false for none, or its own words in place of the usual ones
  hint?: boolean | string;
  // Leave off when the instructions already name the pin, so without a controller there's nothing to add
  badges?: boolean;
}) {
  const { t } = useTranslation();
  const live = useGuideLive();
  const suggested = pins.flatMap((pin) =>
    pin.pin === undefined ? [] : [{ ...pin, pin: pin.pin }]
  );
  const unassigned = useConfigStore((state) =>
    suggested.some(({ target }) => getTargetPin(state, target) < 0)
  );
  if (!live && !badges) {
    return null;
  }
  if (!live) {
    return (
      <Group gap={6} my={6}>
        {pins.map((pin) => (
          <PinBadge key={pin.label} {...pin} />
        ))}
      </Group>
    );
  }
  return (
    <Stack gap="xs" my={6}>
      <SimpleGrid cols={{ base: 1, lg: pins.length > 1 ? 2 : 1 }} spacing="xs" verticalSpacing="xs">
        {pins.map(({ label, target, color, pin, analog }) => (
          <InputTestRow
            key={label}
            compact
            label={label}
            target={target}
            color={color}
            recommendedPin={pin}
            isAnalog={analog}
          />
        ))}
      </SimpleGrid>
      {unassigned && (
        <Button
          size="xs"
          variant="light"
          style={{ alignSelf: 'flex-start' }}
          onClick={() =>
            suggested.forEach(({ target, pin, analog }) => {
              if (getTargetPin(useConfigStore.getState(), target) < 0) {
                setTargetPin(target, pin, analog);
              }
            })
          }
        >
          {t('guides.live.useSuggested', { count: suggested.length })}
        </Button>
      )}
      {hint && (
        <Text size="xs" c="dimmed">
          {typeof hint === 'string' ? hint : t('guides.live.pinsHint')}
        </Text>
      )}
    </Stack>
  );
}

// Something in a step that only means anything with a controller to read, like a status badge
export function LiveOnly({ children }: { children: React.ReactNode }) {
  return useGuideLive() ? <Box my={6}>{children}</Box> : null;
}

// A driver's settings, folded away as its pins rarely need changing
export function DriverSettings({
  kind,
  parentId,
}: {
  kind: keyof proto.IDevice;
  // For one on a secondary Pico
  parentId?: string;
}) {
  const { t } = useTranslation();
  return (
    <Accordion variant="contained" radius="md">
      <Accordion.Item value="settings">
        <Accordion.Control>
          <Text size="sm" fw={600}>
            {t(`guides.live.driverSettings.${kind}`)}
          </Text>
        </Accordion.Control>
        <Accordion.Panel>
          <GuideDeviceEditor kind={kind} parentId={parentId} />
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}

// Adds the driver a step needs, and says so once it's there. For a device of its own (kind), also
// whether it's been found, and its settings.
export function LiveDriver({
  label,
  activeLabel,
  active,
  onEnable,
  kind,
  parentId,
  showFound = true,
  disabled = false,
}: {
  label: string;
  activeLabel: string;
  active: boolean;
  onEnable: () => void;
  kind?: keyof proto.IDevice;
  // For one on a secondary Pico
  parentId?: string;
  // While something else has to be sorted out first, which the step explains
  disabled?: boolean;
  // Leave off for a socket, which has nothing to find until something's plugged in
  showFound?: boolean;
}) {
  const { t } = useTranslation();
  const live = useGuideLive();
  const found = useConfigStore(
    (state) =>
      !kind ||
      Object.values(state.deviceStatus).some(
        (status) =>
          (parentId ? status.parentId === parentId : !status.parentId) &&
          status.device[kind] != null &&
          status.connected
      )
  );
  if (!live || !active) {
    return (
      <Box my={6}>
        <Button
          size="sm"
          leftSection={<IconPlugConnected size={16} />}
          onClick={onEnable}
          disabled={!live || disabled}
        >
          {label}
        </Button>
      </Box>
    );
  }
  return (
    <Stack gap="xs" my={6}>
      <Group gap={6}>
        <Badge color="teal" variant="light" leftSection={<IconCheck size={12} />}>
          {activeLabel}
        </Badge>
        {showFound && !found && (
          <Badge color="yellow" variant="outline">
            {t('guides.live.notFound')}
          </Badge>
        )}
      </Group>
      {kind && <DriverSettings kind={kind} parentId={parentId} />}
    </Stack>
  );
}
