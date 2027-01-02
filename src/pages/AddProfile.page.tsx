import { useState } from 'react';
import { IconArrowLeft, IconFile, IconPlus } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import {
  Alert,
  Anchor,
  Button,
  Group,
  Input,
  SegmentedControl,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { RequireDevice } from '@/components/RequireDevice/RequireDevice';
import { isPinnedProfile } from '@/components/SettingsContext/pinnedProfiles';
import { isMidiOutDevice, useConfigStore } from '@/components/SettingsContext/SettingsContext';
import {
  applyGames,
  Game,
  GameChoice,
  gamePlan,
  gamesConvert,
  gamesFor,
  hasGame,
  instrumentOf,
  keyboardParts,
} from '@/guides/finish/gameSetup';
import { GamesSection } from '@/guides/finish/GamesSection';
import { HostDevicePicker } from '@/guides/finish/HostDevicePicker';
import {
  addEmptyProfile,
  addHostDeviceProfiles,
  devicesWithProfiles,
  hostDeviceGroups,
  hostDeviceProfile,
  isAdapter,
  OUTPUTS,
  profileOutputs,
  rulesFor,
  WIRED_DEVICES,
  wiredProfileCount,
} from '@/guides/finish/hostDevicesSetup';
import { BuildChooser } from '@/guides/setup/BuildChooser';
import { PICK_CONTROLLERS } from '@/guides/setup/builds';
import classes from './AddProfile.page.module.css';

const WIRED_KEYS = new Set(WIRED_DEVICES.map((device) => device.key));

// The first profile comes from picking what's being built. After that, or when that's turned down, it's
// the kinds of controller.
export function AddProfilePage() {
  const simpleMode = useConfigStore((state) => state.simpleMode);
  const empty = useConfigStore((state) => (state.config.profiles ?? []).every(isPinnedProfile));
  const [searchParams] = useSearchParams();
  // Picking a build can add its profile, which shouldn't swap the page before the next one opens
  const [started, setStarted] = useState(false);

  if (simpleMode) {
    return <Navigate to="/" />;
  }
  return (
    <RequireDevice>
      {(empty || started) && !searchParams.has('pick') ? (
        <BuildChooser manual={PICK_CONTROLLERS} onStart={() => setStarted(true)} />
      ) : (
        <ControllerPicker empty={empty} />
      )}
    </RequireDevice>
  );
}

// Asks which kinds of controller to add a profile for, out of what the devices that are set up can
// read, and makes each one with its inputs already mapped
function ControllerPicker({ empty }: { empty: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const updating = useConfigStore((state) => state.updating);
  const profiles = useConfigStore((state) => state.config.profiles);
  const setActiveProfile = useConfigStore((state) => state.setActiveProfile);
  const deviceTypes = useConfigStore(
    useShallow((state) =>
      Object.values(state.deviceStatus)
        // A MIDI out jack has nothing plugged into it to read
        .filter((status) => !isMidiOutDevice(status.device))
        .map((status) => status.type)
    )
  );
  // Too many connection types to fit side by side on a phone
  const narrow = useMediaQuery('(max-width: 48em)', false, { getInitialValueInEffect: false });
  const [picked, setPicked] = useState<string[]>([]);
  const [showWired, setShowWired] = useState(false);
  const [output, setOutput] = useState<keyof typeof OUTPUTS>('usb');
  const [games, setGames] = useState<Game[]>([]);
  // What's been changed for each guitar or drum kit, by the key it has in instruments
  const [choices, setChoices] = useState<
    Record<string, Omit<GameChoice, 'games'> & { included?: boolean }>
  >({});

  const hideWired = !showWired && isAdapter(deviceTypes, profiles);
  const groups = hostDeviceGroups(deviceTypes, output).filter(
    ({ key }) => key !== 'wired' || !hideWired
  );
  const outputs = profileOutputs(deviceTypes);
  const have = devicesWithProfiles(profiles, output);
  const adding = groups
    .flatMap((group) => group.devices)
    .filter((device) => picked.includes(device.key) && !have.has(device.key));
  const wired = adding.filter((device) => WIRED_KEYS.has(device.key)).length;

  // The guitars and drums that games can be set up for: the ones being added, as their profiles will
  // be, then the ones already there, with the games each hasn't been set up for. All are over USB.
  const existing = (profiles ?? []).filter(
    (profile) => instrumentOf(profile) && rulesFor(profile, 'usb').length > 0
  );
  const instruments =
    output !== 'usb'
      ? []
      : [
          ...adding
            .map((device) => ({
              key: device.key,
              profile: hostDeviceProfile(device),
              games: gamesFor(hostDeviceProfile(device)),
              isNew: true,
              needsPins: WIRED_KEYS.has(device.key),
            }))
            .filter(({ profile }) => instrumentOf(profile)),
          ...existing.map((profile) => ({
            key: `profile-${profile.opts!.uid}`,
            profile,
            games: gamesFor(profile).filter((game) => !hasGame(profiles!, profile, game)),
            isNew: false,
            needsPins: false,
          })),
        ];
  const offered = (['console', 'pc', 'stageTour', 'ps2'] as const).filter((game) =>
    instruments.some((instrument) => instrument.games.includes(game))
  );
  const playing = instruments
    .map((instrument) => ({
      ...instrument,
      games: instrument.games.filter((game) => games.includes(game)),
    }))
    .filter((instrument) => instrument.games.length > 0);
  const anyNew = playing.some(({ isNew }) => isNew);
  const gameSetups = playing.map((instrument) => {
    const { included, ...rest } = choices[instrument.key] ?? {};
    const choice: GameChoice = { ...rest, games: instrument.games };
    return {
      ...instrument,
      choice,
      // Ones already there are left alone unless they're ticked, or there's nothing else to set up
      included: included ?? (instrument.isNew || !anyNew),
      plan: gamePlan(instrument.profile, choice),
      failed: !gamesConvert(instrument.profile, choice),
    };
  });
  const settingUp = gameSetups.filter(({ included, plan }) => included && plan.buttons.length > 0);
  const blocked = settingUp.some(({ plan, failed }) => plan.clash || failed);
  const total =
    adding.length + settingUp.reduce((sum, { plan }) => sum + keyboardParts(plan).length, 0);

  const open = (profileIdx: number) => {
    setActiveProfile(profileIdx.toString(), 0);
    navigate('/profiles');
  };

  const add = () => {
    const first = addHostDeviceProfiles(adding, output);
    const added = (useConfigStore.getState().config.profiles ?? []).slice(
      first,
      first + adding.length
    );
    // Taken before setting up the games, as their keyboard profiles move the rest down
    const uids = settingUp.map(({ key, profile, isNew }) =>
      isNew
        ? added[adding.findIndex((device) => device.key === key)].opts!.uid!
        : profile.opts!.uid!
    );
    const openUid = added[0]?.opts?.uid ?? uids[0];
    settingUp.forEach(({ choice }, i) => applyGames(uids[i], choice));
    open(
      (useConfigStore.getState().config.profiles ?? []).findIndex(
        (profile) => profile.opts?.uid === openUid
      )
    );
  };

  return (
    <Stack gap="lg">
      <div>
        {empty && (
          <Button
            component={Link}
            to="/profiles/new"
            variant="subtle"
            size="xs"
            color="gray"
            px={0}
            leftSection={<IconArrowLeft size={14} />}
          >
            {t('addProfiles.builds.back')}
          </Button>
        )}
        <Title order={1} size="h2">
          {t('addProfiles.title')}
        </Title>
        <Text size="sm" c="dimmed">
          {t('addProfiles.description')}
        </Text>
      </div>
      {outputs.length > 1 && (
        <Input.Wrapper
          label={t('addProfiles.output')}
          description={t('addProfiles.outputDescription')}
        >
          <div>
            <SegmentedControl
              mt={6}
              orientation={narrow ? 'vertical' : 'horizontal'}
              fullWidth={narrow}
              value={output}
              onChange={(value) => setOutput(value as keyof typeof OUTPUTS)}
              data={outputs.map((value) => ({
                value,
                label: t(`assignments.emulation_mode.${value}`),
              }))}
            />
          </div>
        </Input.Wrapper>
      )}
      <HostDevicePicker
        groups={groups}
        have={have}
        picked={picked}
        onChange={setPicked}
        showTitles
      />
      {hideWired && (
        <Text size="sm" c="dimmed">
          {t('addProfiles.wiredHidden')}{' '}
          <Anchor component="button" type="button" size="sm" onClick={() => setShowWired(true)}>
            {t('addProfiles.showWired')}
          </Anchor>
        </Text>
      )}
      {wired > 0 && wired + wiredProfileCount(profiles, output) > 1 && (
        <Alert variant="light" color="yellow" title={t('addProfiles.wiredTurns.title')}>
          <Text size="sm">{t('addProfiles.wiredTurns.body')}</Text>
        </Alert>
      )}
      {offered.length > 0 && (
        <GamesSection
          offered={offered}
          games={games.filter((game) => offered.includes(game))}
          onGamesChange={setGames}
          instruments={gameSetups}
          onChange={(key, change) =>
            setChoices((all) => ({ ...all, [key]: { ...all[key], ...change } }))
          }
        />
      )}
      <Text size="sm" c="dimmed">
        {t('addProfiles.missing')}{' '}
        <Anchor component={Link} to="/devices" size="sm">
          {t('addProfiles.openDevices')}
        </Anchor>
      </Text>
      <Group className={classes.actions}>
        <Button
          leftSection={<IconPlus size={16} />}
          disabled={updating || blocked || (adding.length === 0 && settingUp.length === 0)}
          onClick={add}
        >
          {total === 0 && settingUp.length > 0
            ? t('guides.finish.games.apply')
            : t('addProfiles.add', { count: Math.max(1, total) })}
        </Button>
        <Button
          variant="default"
          leftSection={<IconFile size={16} />}
          disabled={updating}
          onClick={() => open(addEmptyProfile(output))}
        >
          {t('addProfiles.empty')}
        </Button>
      </Group>
    </Stack>
  );
}
