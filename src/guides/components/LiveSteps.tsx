import { List } from '@mantine/core';

// Numbered steps that can have controls in them, which get the full width to lay out in. A list's
// items are otherwise only as wide as their contents.
export function LiveSteps({ children }: { children: React.ReactNode }) {
  return (
    <List
      type="ordered"
      spacing="sm"
      size="sm"
      styles={{ itemWrapper: { display: 'block' }, itemLabel: { display: 'block' } }}
    >
      {children}
    </List>
  );
}
