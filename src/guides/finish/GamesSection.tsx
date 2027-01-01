import { useTranslation } from 'react-i18next';
import { Checkbox, Paper, Stack, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { GameButtons, GameCards } from './GameChoices';
import { Game, GameChoice, instrumentOf } from './gameSetup';

export interface GameInstrument {
  key: string;
  profile: proto.IProfile;
  isNew: boolean;
  // Whether it has to be added before its pins, which the button to hold is one of, can be picked
  needsPins: boolean;
  choice: GameChoice;
  included: boolean;
  failed: boolean;
}

// The games that need more setting up, for every guitar and drum kit at once: which are played, then
// the buttons to hold for each
export function GamesSection({
  offered,
  games,
  onGamesChange,
  instruments,
  onChange,
}: {
  offered: Game[];
  games: Game[];
  onGamesChange: (games: Game[]) => void;
  // The ones a game picked can be set up for
  instruments: GameInstrument[];
  onChange: (key: string, change: Partial<GameChoice> & { included?: boolean }) => void;
}) {
  const { t } = useTranslation();
  const F = 'addProfiles.games';
  const noButtons = ({ profile, needsPins }: GameInstrument) =>
    needsPins
      ? t(`${F}.pinsFirst`)
      : t(instrumentOf(profile) === 'drums' ? 'guides.finish.games.noButtons' : `${F}.noFrets`);

  return (
    <Stack gap="sm">
      <div>
        <Text size="sm" fw={700}>
          {t(`${F}.title`)}
        </Text>
        <Text size="sm" c="dimmed">
          {t(`${F}.description`)}
        </Text>
      </div>
      <GameCards games={offered} value={games} onChange={onGamesChange} pcBody={t(`${F}.pcBody`)} />
      {games.length > 0 &&
        instruments.map((instrument) => {
          const { key, profile, isNew, choice, included, failed } = instrument;
          return (
            <Paper key={key} withBorder radius="md" p="md">
              <Stack gap="sm">
                <Checkbox
                  checked={included}
                  onChange={(event) => onChange(key, { included: event.currentTarget.checked })}
                  label={profile.opts?.name}
                  description={isNew ? undefined : t('guides.finish.hostDevices.haveProfile')}
                  styles={{ label: { fontWeight: 600 } }}
                />
                {included && (
                  <GameButtons
                    profile={profile}
                    choice={choice}
                    onChange={({ parts, buttons }) => onChange(key, { parts, buttons })}
                    noButtons={noButtons(instrument)}
                    failed={failed}
                  />
                )}
              </Stack>
            </Paper>
          );
        })}
    </Stack>
  );
}
