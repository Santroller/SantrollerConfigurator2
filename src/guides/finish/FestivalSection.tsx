import { useTranslation } from 'react-i18next';
import { Checkbox, Paper, Stack, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { FestivalButtons, FestivalGames } from './FestivalChoices';
import { FestivalChoice, instrumentOf } from './festivalSetup';

export interface FestivalInstrument {
  key: string;
  profile: proto.IProfile;
  isNew: boolean;
  // Whether it has to be added before its pins, which the button to hold is one of, can be picked
  needsPins: boolean;
  choice: FestivalChoice;
  included: boolean;
  failed: boolean;
}

// Fortnite Festival for every guitar and drum kit at once: where it's played, then the buttons to
// hold for each
export function FestivalSection({
  games,
  onGamesChange,
  instruments,
  onChange,
}: {
  games: string[];
  onGamesChange: (games: string[]) => void;
  instruments: FestivalInstrument[];
  onChange: (key: string, change: Partial<FestivalChoice> & { included?: boolean }) => void;
}) {
  const { t } = useTranslation();
  const F = 'addProfiles.festival';
  const noButtons = ({ profile, needsPins }: FestivalInstrument) =>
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
      <FestivalGames value={games} onChange={onGamesChange} pcBody={t(`${F}.pcBody`)} />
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
                  <FestivalButtons
                    profile={profile}
                    choice={choice}
                    onChange={({ parts, partButtons, pcButton }) =>
                      onChange(key, { parts, partButtons, pcButton })
                    }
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
