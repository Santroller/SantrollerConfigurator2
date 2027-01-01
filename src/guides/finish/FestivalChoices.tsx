import { IconAlertTriangle } from '@tabler/icons-react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, Checkbox, Group, Select, SimpleGrid, Stack, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { FestivalChoice, FestivalPart, festivalPlan } from './festivalSetup';

const G = 'guides.finish.games';

// Cards to tick where Fortnite Festival will be played
export function FestivalGames({
  value,
  onChange,
  pcBody,
}: {
  value: string[];
  onChange: (games: string[]) => void;
  pcBody: string;
}) {
  const { t } = useTranslation();
  return (
    <Checkbox.Group value={value} onChange={onChange}>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        {['console', 'pc'].map((game) => (
          <Checkbox.Card
            key={game}
            value={game}
            radius="md"
            p="md"
            style={{ display: 'flex', alignItems: 'flex-start' }}
          >
            <Group align="flex-start" gap="sm" wrap="nowrap">
              <Checkbox.Indicator mt={2} />
              <div>
                <Text size="sm" fw={600}>
                  {t(`${G}.${game}.title`)}
                </Text>
                <Text size="xs" c="dimmed">
                  {game === 'pc' ? pcBody : t(`${G}.console.body`)}
                </Text>
              </div>
            </Group>
          </Checkbox.Card>
        ))}
      </SimpleGrid>
    </Checkbox.Group>
  );
}

// The parts to set up from a guitar or drum profile, and the button held for each
export function FestivalButtons({
  profile,
  choice,
  onChange,
  noButtons,
  failed,
}: {
  profile: proto.IProfile | undefined;
  choice: FestivalChoice;
  onChange: (choice: FestivalChoice) => void;
  // What to say when it has nothing that can be held
  noButtons: string;
  // Whether none of its inputs have a key in Festival
  failed?: boolean;
}) {
  const { t } = useTranslation();
  const { buttons, allParts, parts, partChoice, pcChoice, wantConsole, wantPc, clash } =
    festivalPlan(profile, choice);
  const buttonData = buttons.map(({ name, label }) => ({ value: name, label: t(label) }));
  const set = (change: Partial<FestivalChoice>) => onChange({ ...choice, ...change });
  if (!wantConsole && !wantPc) {
    return null;
  }
  if (buttons.length === 0) {
    return (
      <Alert variant="light" color="orange" icon={<IconAlertTriangle size={18} />}>
        {noButtons}
      </Alert>
    );
  }

  return (
    <>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        {wantConsole && (
          <Stack gap="sm">
            {/* Each part ticked gets a keyboard profile of its own, picked by its own button */}
            <Checkbox.Group
              label={t(`${G}.console.partsLabel`)}
              description={t(`${G}.console.holdDesc`)}
              value={parts}
              onChange={(value) => value.length > 0 && set({ parts: value as FestivalPart[] })}
            >
              <Group gap="md" mt={6}>
                {allParts.map((part) => (
                  <Checkbox key={part} value={part} label={t(`defaults_dialog.presets.${part}`)} />
                ))}
              </Group>
            </Checkbox.Group>
            {parts.map((part) => (
              <Select
                key={part}
                label={t(`${G}.console.holdLabel`, {
                  part: t(`defaults_dialog.presets.${part}`),
                })}
                data={buttonData}
                value={partChoice(part)}
                onChange={(button) =>
                  set({ partButtons: { ...choice.partButtons, [part]: button } })
                }
                allowDeselect={false}
              />
            ))}
          </Stack>
        )}
        {wantPc && (
          <Select
            label={t(`${G}.pc.holdLabel`)}
            description={t(`${G}.pc.holdDesc`)}
            data={buttonData}
            value={pcChoice}
            onChange={(pcButton) => set({ pcButton })}
            allowDeselect={false}
          />
        )}
      </SimpleGrid>
      {clash && (
        <Alert variant="light" color="orange" icon={<IconAlertTriangle size={18} />}>
          {t(`${G}.clash`)}
        </Alert>
      )}
      {failed && (
        <Alert variant="light" color="orange" icon={<IconAlertTriangle size={18} />}>
          <Trans
            i18nKey={`${G}.convertFailed`}
            values={{ name: profile?.opts?.name }}
            components={{ strong: <strong /> }}
          />
        </Alert>
      )}
    </>
  );
}
