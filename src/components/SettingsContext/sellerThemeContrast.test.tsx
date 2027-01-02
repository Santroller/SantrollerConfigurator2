import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Badge, Button, Chip, MantineProvider, ThemeIcon } from '@mantine/core';
import { sellerTheme } from './sellerTheme';

const render = (color: string) =>
  renderToStaticMarkup(
    <MantineProvider theme={sellerTheme(color)}>
      <Button>Save</Button>
      <Badge>Active</Badge>
      <Chip checked>On</Chip>
      <ThemeIcon />
    </MantineProvider>
  );

describe('text on the seller color', () => {
  it.each([
    ['#5db007', 'black'],
    ['#ffdd00', 'black'],
    ['#1a2b6d', 'white'],
  ])('on %s is %s everywhere', (color, text) => {
    const html = render(color);
    for (const name of ['button', 'badge', 'chip', 'ti']) {
      expect(html).toContain(`--${name}-color:var(--mantine-color-${text})`);
    }
  });
});
