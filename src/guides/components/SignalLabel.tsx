import { ReactNode } from 'react';
import { ColorSwatch, Group, Text } from '@mantine/core';
import { WireColour } from '../wiringText';

// The dot's colour for each wire colour
export const SWATCH: Record<WireColour, string> = {
  black: '#000',
  blue: 'var(--mantine-color-blue-6)',
  brown: '#8b5a2b',
  cyan: 'var(--mantine-color-cyan-5)',
  green: 'var(--mantine-color-green-6)',
  grey: 'var(--mantine-color-gray-5)',
  orange: 'var(--mantine-color-orange-6)',
  pink: 'var(--mantine-color-pink-5)',
  red: 'var(--mantine-color-red-6)',
  white: '#fff',
  yellow: 'var(--mantine-color-yellow-5)',
};

// A signal in a pinout table: a dot in its wire's colour (two for a striped or two-coloured wire),
// then its name in plain text, so the name stays readable whatever the colour. Leave colour out
// where cables don't keep to one colour scheme (Wii extension cables, LED strips), so a dot can't
// send anyone to the wrong wire
export function SignalLabel({
  colour,
  children,
}: {
  colour?: WireColour | readonly WireColour[];
  children: ReactNode;
}) {
  const colours = colour === undefined ? [] : typeof colour === 'string' ? [colour] : colour;
  if (!colours.length) {
    return <Text size="sm">{children}</Text>;
  }
  return (
    <Group gap="xs" wrap="nowrap">
      <Group gap={2} wrap="nowrap" style={{ flexShrink: 0 }}>
        {colours.map((c) => (
          <ColorSwatch key={c} color={SWATCH[c]} size={12} />
        ))}
      </Group>
      <Text size="sm">{children}</Text>
    </Group>
  );
}
