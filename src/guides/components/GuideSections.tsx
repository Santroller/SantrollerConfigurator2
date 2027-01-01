import React, { createContext, useContext, useEffect, useRef } from 'react';
import { IconArrowRight, IconCheck } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { Accordion, Badge, Button, Group, Text } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { useGuideChoices } from '../guideChoices';
import { GuideStep } from '../types';

// Set for a step shown as a section of a page, or as the whole of one, whose title is already there and
// which has no steps to go between
export const GuideSectionContext = createContext(false);

export function useInGuideSection() {
  return useContext(GuideSectionContext);
}

// Whether the driver a part needs is on, as going to the next one doesn't turn it on
function DriverStatus({ driver }: { driver: NonNullable<GuideStep['driver']> }) {
  const { t } = useTranslation();
  const connected = useConfigStore((state) => state.connected);
  const choices = useGuideChoices((state) => state.choices);
  const on = useConfigStore((state) => driver(state, choices));
  if (!connected) {
    return null;
  }
  return on ? (
    <Badge color="teal" variant="light" leftSection={<IconCheck size={12} />}>
      {t('guides.sections.driverOn')}
    </Badge>
  ) : (
    <Badge color="yellow" variant="outline">
      {t('guides.sections.driverOff')}
    </Badge>
  );
}

// How much of a part has pins or inputs assigned in the profile. Says nothing of whether it works.
function SectionStatus({ step }: { step: GuideStep }) {
  const { t } = useTranslation();
  const progress = useConfigStore(
    useShallow((state) => (state.connected ? step.progress?.(state) : undefined))
  );
  if (!progress) {
    return null;
  }
  const { done, total, pins } = progress;
  const kind = pins ? 'pins' : 'inputs';
  if (done === 0) {
    return (
      <Badge color="yellow" variant="outline">
        {t('guides.sections.none', { count: total })}
      </Badge>
    );
  }
  if (done >= total) {
    return (
      <Badge color="teal" variant="light" leftSection={<IconCheck size={12} />}>
        {t(`guides.sections.${kind}.done`, { count: total })}
      </Badge>
    );
  }
  return (
    <Badge color="yellow" variant="light">
      {t(`guides.sections.${kind}.partial`, { done, total })}
    </Badge>
  );
}

// Every part of a guide on one page, each opening in place, so any of them can be gone straight to.
// The open one is in the URL (?step=<id>), the same as a step, so links point at either.
// The notice says why the sections can't set anything up yet, so it goes where the reader is: in the open
// one, or above them all.
export function GuideSections({ steps, notice }: { steps: GuideStep[]; notice?: React.ReactNode }) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const openId = steps.find((step) => step.id === searchParams.get('step'))?.id ?? null;
  const currentProfile = useConfigStore((state) => state.currentProfile);
  const items = useRef<Record<string, HTMLDivElement | null>>({});

  // Keeps the rest of the URL, which says when the setup guide opened this
  const open = (id: string | null) =>
    setSearchParams(
      (params) => {
        if (id) {
          params.set('step', id);
        } else {
          params.delete('step');
        }
        return params;
      },
      { replace: true }
    );

  // Opening one closes the last, which moves everything below it, so its heading can end up out of view
  useEffect(() => {
    const item = openId ? items.current[openId] : null;
    if (!item) {
      return;
    }
    const { top } = item.getBoundingClientRect();
    if (top < 60 || top > window.innerHeight * 0.6) {
      item.scrollIntoView({ block: 'start' });
    }
  }, [openId]);

  return (
    <>
      {!openId && notice}
      <Accordion
        variant="separated"
        radius="md"
        order={2}
        // The heading has to be where it'll stay by the time it's scrolled to
        transitionDuration={0}
        styles={{ label: { paddingBlock: 'var(--mantine-spacing-xs)' } }}
        value={openId}
        onChange={open}
      >
        {steps.map((step, idx) => {
          const next = steps[idx + 1];
          return (
            <Accordion.Item
              key={step.id}
              value={step.id}
              ref={(element: HTMLDivElement | null) => {
                items.current[step.id] = element;
              }}
              style={{ scrollMarginTop: 72 }}
            >
              <Accordion.Control>
                <Group justify="space-between" gap="xs" pr="sm">
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <Text fw={600}>{step.title}</Text>
                    <Text size="sm" c="dimmed">
                      {step.description}
                    </Text>
                  </div>
                  {!notice && <SectionStatus step={step} />}
                  {!notice && step.driver && <DriverStatus driver={step.driver} />}
                </Group>
              </Accordion.Control>
              <Accordion.Panel>
                {/* Only the open one runs, as steps read the controller and some act on being left */}
                {openId === step.id && (
                  <GuideSectionContext value>
                    {notice}
                    {/* Starts over for another profile, as what's picked in it was for the last one */}
                    <step.render key={currentProfile} />
                    {next && (
                      <Group justify="flex-end" mt="md">
                        <Button
                          variant="default"
                          rightSection={<IconArrowRight size={16} />}
                          onClick={() => open(next.id)}
                        >
                          {t('guides.sections.next', { title: next.shortTitle })}
                        </Button>
                      </Group>
                    )}
                  </GuideSectionContext>
                )}
              </Accordion.Panel>
            </Accordion.Item>
          );
        })}
      </Accordion>
    </>
  );
}
