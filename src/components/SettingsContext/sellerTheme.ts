import {
  Badge,
  Chip,
  darken,
  lighten,
  MantineColorsTuple,
  MantineThemeOverride,
  ThemeIcon,
} from '@mantine/core';
import { theme } from '@/theme';

export function isSellerColor(color: string | null | undefined): color is string {
  return !!color && /^#[\da-f]{6}$/i.test(color);
}

// The tool's theme with the seller's color in place of the usual blue. The color is read off the
// controller, so anything that isn't one is ignored
export function sellerTheme(color: string | null | undefined): MantineThemeOverride {
  if (!isSellerColor(color)) {
    return theme;
  }
  // Mantine fills buttons with shade 6 in light mode and 8 in dark mode, and uses the one after for
  // hovering, so both are the color itself
  const hover = darken(color, 0.12);
  const shades: MantineColorsTuple = [
    lighten(color, 0.9),
    lighten(color, 0.8),
    lighten(color, 0.65),
    lighten(color, 0.5),
    lighten(color, 0.35),
    lighten(color, 0.15),
    color,
    hover,
    color,
    hover,
  ];
  return {
    ...theme,
    colors: { ...theme.colors, seller: shades },
    primaryColor: 'seller',
    // Dark text on a light color, as white wouldn't be readable
    autoContrast: true,
    components: {
      ...theme.components,
      // Mantine only picks the text color for these when they're given a variant or color, and
      // leaves it white otherwise. Filled is what they are anyway
      Badge: Badge.extend({ defaultProps: { variant: 'filled' } }),
      Chip: Chip.extend({ defaultProps: { variant: 'filled' } }),
      ThemeIcon: ThemeIcon.extend({ defaultProps: { variant: 'filled' } }),
    },
  };
}
