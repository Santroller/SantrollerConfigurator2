import { useState } from 'react';
import { IconFile, IconPlus } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router-dom';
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
import { isMidiOutDevice, useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { FestivalSection } from '@/guides/finish/FestivalSection';
import {
  applyFestival,
  FestivalChoice,
  festivalConverts,
  festivalPlan,
  hasFestival,
  instrumentOf,
} from '@/guides/finish/festivalSetup';
import { HostDevicePicker } from '@/guides/finish/HostDevicePicker';
import {
  addEmptyProfile,
  addHostDeviceProfiles,
  devicesWithProfiles,
  hostDeviceGroups,
  hostDeviceProfile,
  OUTPUTS,
  profileOutputs,
  rulesFor,
  WIRED_DEVICES,
  wiredProfileCount,
} from '@/guides/finish/hostDevicesSetup';
import classes from './AddProfile.page.module.css';

const WIRED_KEYS = new Set(WIRED_DEVICES.map((device) => device.key));

// Asks which kinds of controller to add a profile for, out of what the devices that are set up can
// read, and makes each one with its inputs already mapped
export function AddProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const simpleMode = useConfigStore((state) => state.simpleMode);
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
  const [output, setOutput] = useState<keyof typeof OUTPUTS>('usb');
  const [festivalGames, setFestivalGames] = useState<string[]>([]);
  // What's been changed for each guitar or drum kit, by the key it has in instruments
  const [festivalChoices, setFestivalChoices] = useState<
    Record<string, Omit<FestivalChoice, 'games'> & { included?: boolean }>
  >({});

  if (simpleMode) {
    return <Navigate to="/" />;
  }

  const groups = hostDeviceGroups(deviceTypes, output);
  const outputs = profileOutputs(deviceTypes);
  const have = devicesWithProfiles(profiles, output);
  const adding = groups
    .flatMap((group) => group.devices)
    .filter((device) => picked.includes(device.key) && !have.has(device.key));
  const wired = adding.filter((device) => WIRED_KEYS.has(device.key)).length;

  // The guitars and drums Fortnite Festival can be set up for: the ones being added, as their profiles
  // will be, then the ones already there that it hasn't been set up for. It's played over USB.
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
              isNew: true,
              needsPins: WIRED_KEYS.has(device.key),
            }))
            .filter(({ profile }) => instrumentOf(profile)),
          ...existing
            .filter((profile) => !hasFestival(profiles!, profile))
            .map((profile) => ({
              key: `profile-${profile.opts!.uid}`,
              profile,
              isNew: false,
              needsPins: false,
            })),
        ];
  const anyNew = instruments.some(({ isNew }) => isNew);
  const festival = instruments.map((instrument) => {
    const { included, ...rest } = festivalChoices[instrument.key] ?? {};
    const choice: FestivalChoice = { ...rest, games: festivalGames };
    return {
      ...instrument,
      choice,
      // Ones already there are left alone unless they're ticked, or there's nothing else to set up
      included: included ?? (instrument.isNew || !anyNew),
      plan: festivalPlan(instrument.profile, choice),
      failed: !festivalConverts(instrument.profile, choice),
    };
  });
  const settingUp = festival.filter(
    ({ included, plan }) => included && plan.buttons.length > 0 && (plan.wantConsole || plan.wantPc)
  );
  const blocked = settingUp.some(({ plan, failed }) => plan.clash || failed);
  const total =
    adding.length +
    settingUp.reduce((sum, { plan }) => sum + (plan.wantConsole ? plan.parts.length : 0), 0);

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
    // Taken before setting up Festival, as its keyboard profiles move the rest down
    const uids = settingUp.map(({ key, profile, isNew }) =>
      isNew
        ? added[adding.findIndex((device) => device.key === key)].opts!.uid!
        : profile.opts!.uid!
    );
    const openUid = added[0]?.opts?.uid ?? uids[0];
    settingUp.forEach(({ choice }, i) => applyFestival(uids[i], choice));
    open(
      (useConfigStore.getState().config.profiles ?? []).findIndex(
        (profile) => profile.opts?.uid === openUid
      )
    );
  };

  return (
    <RequireDevice>
      <Stack gap="lg">
        <div>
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
        {wired > 0 && wired + wiredProfileCount(profiles, output) > 1 && (
          <Alert variant="light" color="yellow" title={t('addProfiles.wiredTurns.title')}>
            <Text size="sm">{t('addProfiles.wiredTurns.body')}</Text>
          </Alert>
        )}
        {festival.length > 0 && (
          <FestivalSection
            games={festivalGames}
            onGamesChange={setFestivalGames}
            instruments={festival}
            onChange={(key, change) =>
              setFestivalChoices((all) => ({ ...all, [key]: { ...all[key], ...change } }))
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
    </RequireDevice>
  );
}
