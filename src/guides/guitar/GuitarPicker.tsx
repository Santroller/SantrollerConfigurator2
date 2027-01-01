import { useEffect } from 'react';
import { IconPlus } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Select, Text } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { addBuildProfile } from '../setup/buildProfile';
import { GuitarFamily, isWiredGuitar, useGuitarFamily } from './guitarMappingUtils';

const P = 'guides.direct-pico-guitar.picker';

// Whether the profile the guide would set up isn't the kind of guitar it's for, wired straight to the board
export function useNeedsGuitar(family: GuitarFamily) {
  return useConfigStore(
    (state) =>
      state.connected && !isWiredGuitar(state.config.profiles?.[state.currentProfile], family)
  );
}

// Opening the guide never turns another profile into a guitar, so without one this offers to add it
export function GuitarNeededNotice() {
  const { t } = useTranslation();
  const family = useGuitarFamily();
  const updating = useConfigStore((state) => state.updating);
  return (
    <Alert variant="light" color="yellow" title={t(`${P}.noneTitle.${family}`)} mb="md">
      <Text size="sm" mb="xs">
        {t(`${P}.none`)}
      </Text>
      <Button
        size="xs"
        leftSection={<IconPlus size={14} />}
        disabled={updating}
        onClick={() => addBuildProfile(`direct-${family}-guitar`)}
      >
        {t(`${P}.add`)}
      </Button>
    </Alert>
  );
}

// Which of the controller's wired guitars every part of the guide is about, when there's more than one
export function GuitarPicker() {
  const { t } = useTranslation();
  const family = useGuitarFamily();
  const connected = useConfigStore((state) => state.connected);
  const profiles = useConfigStore((state) => state.config.profiles);
  const currentProfile = useConfigStore((state) => state.currentProfile);
  const setActiveProfile = useConfigStore((state) => state.setActiveProfile);
  const needsGuitar = useNeedsGuitar(family);
  const guitars = (profiles ?? []).flatMap((profile, idx) =>
    isWiredGuitar(profile, family) ? [{ value: String(idx), label: profile.opts.name ?? '' }] : []
  );
  const first = guitars[0]?.value;

  // Starts on a guitar when there is one
  useEffect(() => {
    if (needsGuitar && first !== undefined) {
      setActiveProfile(first, 0);
    }
  }, [needsGuitar, first]);

  if (!connected || guitars.length < 2) {
    return null;
  }
  return (
    <Select
      label={t(`${P}.profile`)}
      data={guitars}
      value={needsGuitar ? null : String(currentProfile)}
      onChange={(value) => value != null && setActiveProfile(value, 0)}
      allowDeselect={false}
      maw={320}
      mb="md"
    />
  );
}
