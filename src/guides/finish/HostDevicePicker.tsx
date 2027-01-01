import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Group, SimpleGrid, Stack, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { HostDevice, HostDeviceGroup } from './hostDevicesSetup';

// Cards to tick kinds of controller with. Kinds that already have a profile stay ticked.
export function HostDevicePicker({
  groups,
  have,
  picked,
  onChange,
  showTitles = groups.length > 1,
}: {
  groups: HostDeviceGroup[];
  have: Set<string>;
  picked: string[];
  onChange: (picked: string[]) => void;
  showTitles?: boolean;
}) {
  const { t } = useTranslation();
  const H = 'guides.finish.hostDevices';

  const card = (device: HostDevice) => (
    <Checkbox.Card
      key={device.key}
      value={device.key}
      radius="md"
      p="sm"
      disabled={have.has(device.key)}
      style={{ display: 'flex', alignItems: 'center' }}
    >
      <Group gap="sm" wrap="nowrap">
        <Checkbox.Indicator disabled={have.has(device.key)} />
        <div>
          <Text size="sm" fw={600}>
            {t(device.label ?? `subType.${proto.SubType[device.type]}`)}
          </Text>
          {have.has(device.key) && (
            <Text size="xs" c="dimmed">
              {t(`${H}.haveProfile`)}
            </Text>
          )}
        </div>
      </Group>
    </Checkbox.Card>
  );

  // Selects every kind in a group, or clears them once they all are
  const selectAll = ({ key, devices, takeTurns }: HostDeviceGroup) => {
    const keys = devices.map((device) => device.key).filter((device) => !have.has(device));
    if (takeTurns || keys.length < 2) {
      return null;
    }
    const all = keys.every((device) => picked.includes(device));
    const others = picked.filter((device) => !keys.includes(device));
    return (
      <Button
        variant="subtle"
        size="compact-xs"
        aria-label={`${t(all ? `${H}.clearAll` : `${H}.selectAll`)}: ${t(`${H}.groups.${key}`)}`}
        onClick={() => onChange(all ? others : [...others, ...keys])}
      >
        {t(all ? `${H}.clearAll` : `${H}.selectAll`)}
      </Button>
    );
  };

  return (
    <Checkbox.Group
      value={[...picked, ...have]}
      onChange={(value) => onChange(value.filter((key) => !have.has(key)))}
    >
      <Stack gap="md">
        {groups.map((group) => (
          <div key={group.key}>
            <Group gap="xs" mb="xs">
              {showTitles && (
                <Text size="sm" fw={700}>
                  {t(`${H}.groups.${group.key}`)}
                </Text>
              )}
              {selectAll(group)}
            </Group>
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="sm">
              {group.devices.map(card)}
            </SimpleGrid>
          </div>
        ))}
      </Stack>
    </Checkbox.Group>
  );
}
