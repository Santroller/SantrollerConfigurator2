import { Group, Progress, Stack, Text } from '@mantine/core';

// What an analog part reads right now
export function LiveReading({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <Stack gap={2}>
      <Group justify="space-between">
        <Text size="xs" c="dimmed">
          {label}
        </Text>
        <Text size="xs" style={{ fontFamily: 'monospace' }}>
          {value} / 65535
        </Text>
      </Group>
      <Progress value={(value / 65535) * 100} color={color} size="xs" radius="sm" />
    </Stack>
  );
}
