import { describe, expect, it } from 'vitest';
import { theme } from '@/theme';
import { sellerTheme } from './sellerTheme';

describe('sellerTheme', () => {
  it('fills buttons with the color itself in light and dark mode', () => {
    const themed = sellerTheme('#ff8800');
    expect(themed.primaryColor).toBe('seller');
    expect(themed.colors?.seller?.[6]).toBe('#ff8800');
    expect(themed.colors?.seller?.[8]).toBe('#ff8800');
    expect(themed.components).toMatchObject(theme.components!);
  });

  it.each([undefined, null, '', '#ff88', 'red', '#ff8800;}body{display:none'])(
    'keeps the usual theme for %s',
    (color) => {
      expect(sellerTheme(color)).toBe(theme);
    }
  );
});
