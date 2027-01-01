import { useState } from 'react';
import { IconCopy } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Divider, Group, ScrollArea, Stack, Text } from '@mantine/core';
import { LazyModal } from '@/components/LazyModal/LazyModal';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import {
  copyableGroups,
  copySettingsInProfile,
  crkdDrumMappings,
  mappingDebounce100us,
  SettingGroup,
  settingGroups,
  similarInputs,
} from './copySettings';

const C = 'inputs.copySettings';
const { Debounce, HoldTick, Min, Max } = proto.CrkdDrumCalibrationType;
// What each group of a CRKD kit's own settings is made of
const CRKD_TYPES: Partial<Record<SettingGroup, proto.CrkdDrumCalibrationType[]>> = {
  crkdDebounce: [Debounce],
  crkdHoldTick: [HoldTick],
  crkdRange: [Min, Max],
};

const crkdKey = (input: proto.IInput) =>
  crkdDrumMappings[input.crkdDrum?.axis ?? proto.CrkdDrumAxisType.CrkdGreenPad];

// Copies some of an input's settings to others in the same profile, like one drum pad's debounce to the
// rest of the kit
export function CopySettingsModal({
  opened,
  onClose,
  ...props
}: {
  opened: boolean;
  onClose: () => void;
  profileIdx: number;
  mappingIdx: number;
  renderInput: (idx: number) => React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <LazyModal opened={opened} onClose={onClose} title={t(`${C}.title`)} size="lg">
      <CopySettings onClose={onClose} {...props} />
    </LazyModal>
  );
}

function CopySettings({
  onClose,
  profileIdx,
  mappingIdx,
  renderInput,
}: {
  onClose: () => void;
  profileIdx: number;
  mappingIdx: number;
  renderInput: (idx: number) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const profile = useConfigStore((state) => state.config.profiles?.[profileIdx]);
  const mappings = profile?.mappings ?? [];
  const from = mappings[mappingIdx];
  const type = profile?.opts.deviceToEmulate ?? proto.SubType.Gamepad;
  const crkd = useConfigStore(
    (state) => state.deviceStatus[from?.input.crkdDrum?.deviceid ?? '']?.crkdDrumCalibration
  );
  const available = from ? settingGroups(from, type) : [];
  const [groups, setGroups] = useState<SettingGroup[]>(() => available.slice(0, 1));
  const [picked, setPicked] = useState<number[]>([]);
  if (!profile || !from) {
    return null;
  }

  // Inputs that none of the ticked settings fit aren't offered
  const targets = mappings.flatMap((mapping, idx) =>
    idx !== mappingIdx && copyableGroups(from, mapping, type, groups).length > 0 ? [idx] : []
  );
  const similar = targets.filter((idx) => similarInputs(from, mappings[idx]));
  const sections = [
    { key: 'similar', idxs: similar },
    { key: 'others', idxs: targets.filter((idx) => !similar.includes(idx)) },
  ].filter(({ idxs }) => idxs.length > 0);
  const chosen = picked.filter((idx) => targets.includes(idx));
  const partial = chosen.some(
    (idx) => copyableGroups(from, mappings[idx], type, groups).length < groups.length
  );

  // What's being copied, in a few words
  const summary = (group: SettingGroup) => {
    const crkdValue = (kind: proto.CrkdDrumCalibrationType) =>
      crkd?.[kind]?.[crkdKey(from.input)] ?? 0;
    switch (group) {
      case 'debounce': {
        const mode = from.debounceMode ?? proto.DebounceMode.DebounceRelease;
        const key =
          mode === proto.DebounceMode.DebouncePress
            ? 'press'
            : mode === proto.DebounceMode.DebounceImpulse
              ? 'impulse'
              : 'release';
        return `${t(`${C}.ms`, { value: mappingDebounce100us(from) / 10 })}, ${t(`debounce.mode.${key}`)}`;
      }
      case 'trigger':
        return from.input.digitalTriggerValue?.toString();
      case 'rapidTrigger':
        return t(from.rapidTrigger ? `${C}.on` : `${C}.off`);
      case 'filter':
        return t(
          Object.values(from.filter ?? {}).some((value) => value != null) ? `${C}.on` : `${C}.off`
        );
      case 'calibration':
        return `${from.min ?? 0} - ${from.max ?? 0}`;
      case 'crkdDebounce':
        return t(`${C}.ms`, { value: crkdValue(Debounce) });
      case 'crkdHoldTick':
        return crkdValue(HoldTick).toString();
      case 'crkdRange':
        return `${crkdValue(Min)} - ${crkdValue(Max)}`;
      default:
        return undefined;
    }
  };

  const copy = async () => {
    onClose();
    const store = useConfigStore.getState();
    store.updateProfile(copySettingsInProfile(profile, mappingIdx, chosen, groups), profileIdx);
    // A CRKD kit's settings are in the kit, a value at a time
    for (const kind of groups.flatMap((group) => CRKD_TYPES[group] ?? [])) {
      for (const idx of chosen) {
        const { input } = mappings[idx];
        const value = crkd?.[kind]?.[crkdKey(from.input)];
        if (input.crkdDrum && value != null) {
          await store.updateCrkdDrumCalibration(
            input.crkdDrum.deviceid.toString(),
            kind,
            crkdKey(input),
            value
          );
        }
      }
    }
  };

  return (
    <Stack gap="md">
      <div>
        <Text size="sm" c="dimmed" mb={4}>
          {t(`${C}.from`)}
        </Text>
        {renderInput(mappingIdx)}
      </div>
      <Checkbox.Group
        label={t(`${C}.settings`)}
        value={groups}
        onChange={(value) => setGroups(available.filter((group) => value.includes(group)))}
      >
        <Stack gap="xs" mt={6}>
          {available.map((group) => (
            <Checkbox
              key={group}
              value={group}
              label={t(`${C}.groups.${group}`)}
              description={summary(group)}
            />
          ))}
        </Stack>
      </Checkbox.Group>
      <Divider />
      {targets.length === 0 ? (
        <Text size="sm" c="dimmed">
          {t(groups.length === 0 ? `${C}.pickSettings` : `${C}.noInputs`)}
        </Text>
      ) : (
        <ScrollArea.Autosize mah="40vh" type="auto" offsetScrollbars>
          <Stack gap="md">
            {sections.map(({ key, idxs }) => {
              const all = idxs.every((idx) => chosen.includes(idx));
              const title = t(`${C}.${key}`);
              return (
                <div key={key}>
                  <Group gap="xs" mb="xs">
                    <Text size="sm" fw={700}>
                      {title}
                    </Text>
                    {idxs.length > 1 && (
                      <Button
                        variant="subtle"
                        size="compact-xs"
                        aria-label={`${t(all ? `${C}.clearAll` : `${C}.selectAll`)}: ${title}`}
                        onClick={() =>
                          setPicked([
                            ...picked.filter((idx) => !idxs.includes(idx)),
                            ...(all ? [] : idxs),
                          ])
                        }
                      >
                        {t(all ? `${C}.clearAll` : `${C}.selectAll`)}
                      </Button>
                    )}
                  </Group>
                  <Stack gap="xs">
                    {idxs.map((idx) => (
                      <Checkbox
                        key={idx}
                        checked={chosen.includes(idx)}
                        onChange={(event) =>
                          setPicked(
                            event.currentTarget.checked
                              ? [...picked, idx]
                              : picked.filter((other) => other !== idx)
                          )
                        }
                        label={renderInput(idx)}
                        styles={{ body: { alignItems: 'center' } }}
                      />
                    ))}
                  </Stack>
                </div>
              );
            })}
          </Stack>
        </ScrollArea.Autosize>
      )}
      {partial && (
        <Text size="xs" c="dimmed">
          {t(`${C}.partial`)}
        </Text>
      )}
      <Group justify="flex-end">
        <Button variant="default" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          leftSection={<IconCopy size={16} />}
          disabled={chosen.length === 0}
          onClick={() => void copy()}
        >
          {t(`${C}.copy`, { count: Math.max(1, chosen.length) })}
        </Button>
      </Group>
    </Stack>
  );
}
