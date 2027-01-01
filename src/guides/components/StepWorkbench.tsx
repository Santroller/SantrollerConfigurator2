import React from 'react';
import { IconArrowLeft, IconArrowRight, IconCheck } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Box, Button, Group, Stack, Text, Title } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { useInGuideSection } from './GuideSections';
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

export interface StepWorkbenchProps {
  title: string;
  description?: string;
  guideContent: React.ReactNode;
  // For steps with controls in their instructions, which ask for a controller
  live?: boolean;
  onNext?: () => void;
  onPrevious?: () => void;
  isFirstStep?: boolean;
  isLastStep?: boolean;
  isComplete?: boolean;
  onToggleComplete?: () => void;
  nextLabel?: string;
}

export function StepWorkbench({
  title,
  description,
  guideContent,
  live = false,
  onNext,
  onPrevious,
  isFirstStep = false,
  isLastStep = false,
  isComplete = false,
  onToggleComplete,
  nextLabel,
}: StepWorkbenchProps) {
  const { t } = useTranslation();
  const connected = useConfigStore((state) => state.connected);
  const gated = useGuideDeviceGated();
  // A section of a page already has its title, and nothing to go back or on to
  const section = useInGuideSection();

  const effectiveNextLabel = nextLabel ?? t('guides.nextStep');

  return (
    <Stack gap="xl">
      <Stack gap="md">
        {!section && (
          <div>
            <Title order={2} size="h3" mb={4}>
              {title}
            </Title>
            {description && (
              <Text c="dimmed" size="sm">
                {description}
              </Text>
            )}
          </div>
        )}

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

      {/* Navigation Footer */}
      {!section && (
        <Box
          pt="md"
          style={{
            borderTop: '1px solid var(--mantine-color-default-border)',
          }}
        >
          <Group justify="space-between" align="center">
            <Button
              variant="default"
              size="sm"
              leftSection={<IconArrowLeft size={16} />}
              disabled={isFirstStep}
              onClick={onPrevious}
            >
              {t('guides.previous')}
            </Button>

            <Group gap="sm">
              {onToggleComplete && (
                <Button
                  variant={isComplete ? 'light' : 'subtle'}
                  color={isComplete ? 'teal' : 'gray'}
                  size="sm"
                  leftSection={isComplete ? <IconCheck size={14} /> : undefined}
                  onClick={onToggleComplete}
                >
                  {isComplete ? t('guides.completed') : t('guides.markAsDone')}
                </Button>
              )}

              <Button
                color="blue"
                size="sm"
                rightSection={<IconArrowRight size={16} />}
                onClick={onNext}
              >
                {isLastStep ? t('guides.finishGuide') : effectiveNextLabel}
              </Button>
            </Group>
          </Group>
        </Box>
      )}
    </Stack>
  );
}
