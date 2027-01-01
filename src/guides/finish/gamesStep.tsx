import { useEffect, useRef, useState } from 'react';
import { IconCheck } from '@tabler/icons-react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, Button, Group, Paper, Stack, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { StepActions } from '../components/StepActions';
import { StepWorkbench } from '../components/StepWorkbench';
import { GameButtons, GameCards } from './GameChoices';
import {
  applyGames,
  Game,
  GameChoice,
  gamePlan,
  gamesFor,
  hasKeyboard,
  instrumentOf,
  keyboardParts,
  keyboardProfileName,
} from './gameSetup';

const strong = { strong: <strong /> };

// What the games step says and offers for one guitar or drum profile
function FestivalCard({
  uid,
  choice,
  onChange,
  result,
}: {
  uid: number;
  choice: GameChoice;
  onChange: (choice: GameChoice) => void;
  result?: { done: Game[]; failed: boolean };
}) {
  const { t } = useTranslation();
  const profile = useConfigStore((state) =>
    state.config.profiles?.find((p) => p.opts?.uid === uid)
  );
  const plan = gamePlan(profile, choice);
  const { drums, buttons, buttonFor } = plan;
  const G = 'guides.finish.games';
  // What's said about the guitar or drums themselves
  const I = `${G}.${drums ? 'drums' : 'guitar'}`;
  const labelFor = (name: string | null) =>
    t(buttons.find((button) => button.name === name)?.label ?? []);

  return (
    <Paper withBorder radius="md" p="md">
      <Stack gap="sm">
        <Group gap="xs">
          <Text size="sm" fw={700}>
            {profile?.opts?.name}
          </Text>
          <Text size="xs" c="dimmed">
            {t(`subType.${proto.SubType[profile?.opts?.deviceToEmulate ?? proto.SubType.Gamepad]}`)}
          </Text>
        </Group>
        <GameCards
          games={gamesFor(profile)}
          value={choice.games}
          onChange={(games) => onChange({ ...choice, games })}
          pcBody={t(`${I}.pcBody`)}
        />
        <GameButtons
          profile={profile}
          choice={choice}
          onChange={onChange}
          noButtons={t(`${G}.${drums ? 'noButtons' : 'noFrets'}`)}
          failed={result?.failed}
        />
        {!!result?.done.length && (
          <Alert variant="light" color="teal" icon={<IconCheck size={18} />}>
            <Stack gap={4}>
              {keyboardParts(plan)
                .filter(({ slot }) => result.done.includes(slot === 'stageTour' ? slot : 'console'))
                .map(({ slot, part }) => (
                  <Text key={part} size="sm">
                    <Trans
                      i18nKey={`${I}.consoleDone`}
                      values={{
                        button: labelFor(buttonFor(slot)),
                        profile: keyboardProfileName(profile?.opts?.name, part),
                      }}
                      components={strong}
                    />
                  </Text>
                ))}
              {(['pc', 'ps2'] as const)
                .filter((game) => result.done.includes(game))
                .map((game) => (
                  <Text key={game} size="sm">
                    <Trans
                      i18nKey={`${I}.${game}Done`}
                      values={{ button: labelFor(buttonFor(game)) }}
                      components={strong}
                    />
                  </Text>
                ))}
              {result.done.some(hasKeyboard) && (
                <Text size="xs" c="dimmed">
                  {t(`${I}.copyNote`)}
                </Text>
              )}
            </Stack>
          </Alert>
        )}
      </Stack>
    </Paper>
  );
}

// Which games the guitars and drums are for. Some need more than their profiles on their own, so
// picking one sets that up for each: a keyboard profile, or a rule forcing the mode it needs.
export function GamesStep() {
  const { t } = useTranslation();
  const profiles = useConfigStore((state) => state.config.profiles);
  // Kept by uid, as setting up a game can add keyboard profiles above them, moving them down
  const instruments = (profiles ?? []).flatMap((profile) =>
    instrumentOf(profile) && profile.opts?.uid != null
      ? [{ uid: profile.opts.uid, instrument: instrumentOf(profile)! }]
      : []
  );
  const [choices, setChoices] = useState<Record<number, GameChoice>>({});
  const [results, setResults] = useState<Record<number, { done: Game[]; failed: boolean }>>({});
  const G = 'guides.finish.games';
  const choiceFor = (uid: number) => choices[uid] ?? { games: [] };
  const planFor = (uid: number) =>
    gamePlan(
      useConfigStore.getState().config.profiles?.find((p) => p.opts?.uid === uid),
      choiceFor(uid)
    );
  const ticked = instruments.filter(({ uid }) => choiceFor(uid).games.length > 0);
  const clash = ticked.some(({ uid }) => planFor(uid).clash);
  // The choices last set up, so leaving the step doesn't redo them
  const applied = useRef<string>(undefined);

  // Sets up each profile that has something ticked
  const apply = () => {
    applied.current = JSON.stringify(choices);
    const next: Record<number, { done: Game[]; failed: boolean }> = {};
    for (const { uid } of ticked) {
      const plan = planFor(uid);
      if (plan.buttons.length === 0) {
        continue;
      }
      const converted = applyGames(uid, choiceFor(uid));
      const games = choiceFor(uid).games;
      next[uid] = {
        done: converted ? games : games.filter((game) => !hasKeyboard(game)),
        failed: !converted,
      };
    }
    setResults(next);
  };

  // Leaving sets up whatever's ticked, so it isn't lost by missing the button, unless two choices use
  // the same button
  const leave = useRef(() => {});
  leave.current = () => {
    if (
      useConfigStore.getState().connected &&
      ticked.length > 0 &&
      !clash &&
      applied.current !== JSON.stringify(choices)
    ) {
      apply();
    }
  };
  useEffect(() => () => leave.current(), []);

  const single = instruments.length === 1 ? instruments[0].instrument : undefined;
  const guideContent = (
    <Stack gap="md">
      <Text size="sm">
        {instruments.length === 0
          ? t(`${G}.noInstruments`)
          : t(single === 'drums' ? `${G}.introDrums` : single ? `${G}.intro` : `${G}.introAll`)}
      </Text>
      {instruments.length > 0 && (
        <StepActions>
          <Stack gap="md">
            {instruments.map(({ uid }) => (
              <FestivalCard
                key={uid}
                uid={uid}
                choice={choiceFor(uid)}
                onChange={(choice) => setChoices((all) => ({ ...all, [uid]: choice }))}
                result={results[uid]}
              />
            ))}
            {ticked.length > 0 && (
              <Group>
                <Button leftSection={<IconCheck size={16} />} onClick={apply} disabled={clash}>
                  {t(`${G}.apply`)}
                </Button>
              </Group>
            )}
          </Stack>
        </StepActions>
      )}
    </Stack>
  );

  return <StepWorkbench guideContent={guideContent} />;
}
