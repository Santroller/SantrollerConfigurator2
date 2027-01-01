import { SegmentedControl, Stack, Text, useMatches } from '@mantine/core';

// The one question a step asks before its instructions, which then only cover the answer
export function GuideChoice<T extends string>({
  label,
  options,
  value,
  onChange,
  hint,
  disabled,
}: {
  label: string;
  options: { label: string; value: T }[];
  // null until one's been picked
  value: T | null;
  onChange: (value: T) => void;
  // How to tell it's the one picked
  hint?: React.ReactNode;
  // For one that's already been settled
  disabled?: boolean;
}) {
  // The answers don't fit side by side on a phone
  const orientation = useMatches({ base: 'vertical', sm: 'horizontal' } as const);
  return (
    <Stack gap={4}>
      <Text size="sm" fw={600}>
        {label}
      </Text>
      <SegmentedControl
        size="sm"
        fullWidth
        disabled={disabled}
        // Picking one only changes what's shown, so it doesn't need a controller
        data-guide-choice
        orientation={orientation}
        value={value ?? ''}
        onChange={(next) => onChange(next as T)}
        data={options}
      />
      {hint && (
        <Text size="sm" c="dimmed">
          {hint}
        </Text>
      )}
    </Stack>
  );
}
