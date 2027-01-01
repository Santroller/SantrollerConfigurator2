import React from 'react';
import { Box, Stack } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { ConnectPrompt, useGuideDeviceGated } from './StepActions';
import classes from './GuideGate.module.css';

// The CSS stops clicks on greyed out controls, this stops them being used from the keyboard. Tab
// still moves past them.
function blockGatedKeys(event: React.KeyboardEvent<HTMLElement>) {
  const target = event.target as HTMLElement;
  if (event.key === 'Tab' || target.closest('[data-guide-choice]')) {
    return;
  }
  if (target.matches('button, input, select, textarea, [role]')) {
    event.preventDefault();
    event.stopPropagation();
  }
}

// A step's instructions. Its title and the way to the next one come from the page it's in.
export function StepWorkbench({
  guideContent,
  live = false,
}: {
  guideContent: React.ReactNode;
  // For steps with controls in their instructions, which ask for a controller
  live?: boolean;
}) {
  const connected = useConfigStore((state) => state.connected);
  const gated = useGuideDeviceGated();

  return (
    <Stack gap="md">
      {live && !connected && !gated && <ConnectPrompt />}

      {/* Controls in the instructions are greyed out, the text and links stay usable */}
      <Box
        mt="xs"
        // Lines of text the whole page wide are hard to follow
        maw={live ? 900 : undefined}
        className={gated ? classes.gated : undefined}
        onKeyDownCapture={gated ? blockGatedKeys : undefined}
      >
        {guideContent}
      </Box>
    </Stack>
  );
}
