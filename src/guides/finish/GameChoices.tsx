import { IconAlertTriangle } from '@tabler/icons-react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, Checkbox, Group, Select, SimpleGrid, Stack, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { FestivalPart, Game, GameChoice, gamePlan, GameSlot } from './gameSetup';

const G = 'guides.finish.games';

// Cards to tick the games that'll be played, out of the ones that need setting up
export function GameCards({
  games,
  value,
  onChange,
  pcBody,
}: {
  games: Game[];
  value: Game[];
  onChange: (games: Game[]) => void;
  pcBody: string;
}) {
  const { t } = useTranslation();
  return (
    <Checkbox.Group value={value} onChange={(picked) => onChange(picked as Game[])}>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        {games.map((game) => (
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
                  {game === 'pc' ? pcBody : t(`${G}.${game}.body`)}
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
export function GameButtons({
  profile,
  choice,
  onChange,
  noButtons,
  failed,
}: {
  profile: proto.IProfile | undefined;
  choice: GameChoice;
  onChange: (choice: GameChoice) => void;
  // What to say when it has nothing that can be held
  noButtons: string;
  // Whether none of its inputs have a key in a game picked
  failed?: boolean;
}) {
  const { t } = useTranslation();
  const { buttons, allParts, parts, games, buttonFor, clash } = gamePlan(profile, choice);
  const buttonData = buttons.map(({ name, label }) => ({ value: name, label: t(label) }));
  const set = (change: Partial<GameChoice>) => onChange({ ...choice, ...change });
  const setButton = (slot: GameSlot, button: string | null) =>
    set({ buttons: { ...choice.buttons, [slot]: button } });
  if (games.length === 0) {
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
        {games.includes('console') && (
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
                value={buttonFor(part)}
                onChange={(button) => setButton(part, button)}
                allowDeselect={false}
              />
            ))}
          </Stack>
        )}
        {games
          .filter((game) => game !== 'console')
          .map((game) => (
            <Select
              key={game}
              label={t(`${G}.${game}.holdLabel`)}
              description={t(`${G}.${game}.holdDesc`)}
              data={buttonData}
              value={buttonFor(game)}
              onChange={(button) => setButton(game, button)}
              allowDeselect={false}
            />
          ))}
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
