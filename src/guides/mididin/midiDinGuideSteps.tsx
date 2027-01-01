import React from 'react';
import { IconAlertTriangle, IconMusic, IconTrash } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Alert, Badge, Box, Button, Group, List, Select, Stack, Table, Text } from '@mantine/core';
import { proto } from '@/components/SettingsContext/config';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { GuideStepProps } from '../types';
import { gpPin, labelWithPin } from '../wiringText';
import {
  addMidiDinInput,
  DEFAULT_MIDI_CHANNEL,
  ensureMidiDinDevice,
  findMidiDin,
  isMidiDinConfigured,
  MIDI_DIN_PINS,
  midiDinPinConflicts,
  midiDinPinOption,
  MidiDinPinOption,
  midiDinUartInUse,
  midiSlotChannel,
  pickMidiDinPins,
} from './midiDinSetup';

const P = 'guides.midi-din.steps';
const SCHEMATIC = '/guides/midi/diy-midi-receive-3.3v-v2_schem-1.png';

const MIDI_NOTE_ON = 0x90;
// General MIDI drum names for the notes the MIDI drum defaults map
const GM_DRUM_NOTES = new Set([35, 36, 38, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 57, 59]);
const RECENT_HITS = 8;

/** The RX pin the guide shows: the MIDI input's own, or the one setup would pick */
function useCurrentPins(): MidiDinPinOption {
  const configured = useConfigStore((state) =>
    midiDinPinOption(findMidiDin(state)?.device.midiSerial?.uart.rx)
  );
  const picked = useConfigStore(pickMidiDinPins);
  return configured ?? picked;
}

// Supplies
export function MidiDinIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.din-intro`;
  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>
      <GuideList iconColor="orange" items={t(`${S}.supplies`, { returnObjects: true })} />
      <MoreDetail>
        <Text size="sm">{t(`${S}.detailKeys`)}</Text>
      </MoreDetail>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}

// The RX pin picked on the wiring step. Picking one moves the MIDI input there straight away, and
// the wiring shown follows it.
function useMidiPin() {
  const connected = useConfigStore((state) => state.connected);
  const current = useCurrentPins();
  const deviceRx = useConfigStore((state) => findMidiDin(state)?.device.midiSerial?.uart.rx);
  const [rx, setRx] = React.useState(current.rx);
  const option = midiDinPinOption(rx) ?? current;
  // Derived here, as a selector returning a new array each time would re-render forever
  const deviceStatus = useConfigStore((state) => state.deviceStatus);
  const clashes = (pin: MidiDinPinOption) => ({
    conflicts: midiDinPinConflicts(deviceStatus, pin),
    uartInUse: midiDinUartInUse(deviceStatus, pin),
  });
  const { conflicts, uartInUse } = clashes(option);
  const blocked = conflicts.length > 0 || uartInUse;
  const pick = (value: number) => {
    setRx(value);
    const pin = midiDinPinOption(value);
    const clash = pin && clashes(pin);
    if (connected && pin && clash && !clash.conflicts.length && !clash.uartInUse) {
      ensureMidiDinDevice(pin);
    }
  };
  return {
    connected,
    option,
    conflicts,
    uartInUse,
    blocked,
    applied: deviceRx === option.rx,
    pick,
    apply: () => ensureMidiDinDevice(option),
  };
}

// Building the receiver
export function MidiDinWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.din-wiring`;
  const pin = useMidiPin();

  const guideContent = (
    <Stack gap="md">
      <Box maw={720}>
        <GuidePhoto
          src={SCHEMATIC}
          alt={t(`${S}.schematicCaption`)}
          caption={t(`${S}.schematicCaption`)}
        />
      </Box>

      <LiveSteps>
        <List.Item>
          {t(`${S}.stepSocket`)}
          <Stack gap="sm" my={6}>
            <WireTable
              heading={t(`${S}.thFrom`)}
              pinHeading={t(`${S}.thTo`)}
              rows={['din4', 'din5', 'diode'].map((key) => ({
                key,
                wire: t(`${S}.rows.${key}`),
                pin: t(`${S}.rows.${key}To`),
              }))}
            />
            <Alert color="orange" icon={<IconAlertTriangle size={16} />}>
              {t(`${S}.socketOrder`)}
            </Alert>
          </Stack>
        </List.Item>
        <List.Item>
          {t(`${S}.stepPin`)}
          {/* Only changes the wiring shown until there's a controller to set it on */}
          <Stack gap="xs" my={6} maw={320} data-guide-choice>
            <Select
              aria-label={t(`${S}.pinLabel`)}
              data={MIDI_DIN_PINS.map(({ rx }) => ({ value: String(rx), label: gpPin(rx) }))}
              value={String(pin.option.rx)}
              onChange={(value) => value && pin.pick(parseInt(value, 10))}
              allowDeselect={false}
            />
            {pin.blocked && (
              <Alert color="red" icon={<IconAlertTriangle size={16} />}>
                {t(`${S}.pinInUse`, { pin: `GP${pin.option.rx}` })}
              </Alert>
            )}
          </Stack>
        </List.Item>
        <List.Item>
          {t(`${S}.stepPico`)}
          <Stack gap="sm" my={6}>
            <WireTable
              heading={t(`${S}.thChip`)}
              rows={[
                { key: '6', wire: '6', pin: labelWithPin('3V3(OUT)', 36) },
                { key: '5', wire: '5', pin: labelWithPin('GND', 38) },
                { key: '4', wire: '4', pin: gpPin(pin.option.rx) },
              ]}
            />
            <Alert color="orange" icon={<IconAlertTriangle size={16} />}>
              {t(`${S}.voltage`)}
            </Alert>
          </Stack>
        </List.Item>
        <List.Item>{t(`${S}.stepPullUp`)}</List.Item>
        <List.Item>{t(`${S}.stepCable`)}</List.Item>
      </LiveSteps>

      <MoreDetail>
        <GuideList items={t(`${S}.details`, { returnObjects: true })} />
      </MoreDetail>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      live
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}

const CHANNELS = Array.from({ length: 16 }, (_, i) => String(i + 1));

// Picking the kit's channel and turning the MIDI input on
export function MidiDinSetupStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.din-setup`;
  const configured = useConfigStore(isMidiDinConfigured);
  const current = useCurrentPins();
  const slotChannel = useConfigStore(midiSlotChannel);
  const [channel, setChannel] = React.useState(slotChannel ?? DEFAULT_MIDI_CHANNEL);
  // Picking another channel needs setting up again
  const active = configured && slotChannel === channel;
  const enable = () => addMidiDinInput(current, channel);

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepChannel`)}
          <Select
            my={6}
            maw={160}
            aria-label={t(`${S}.channelLabel`)}
            data={CHANNELS}
            value={String(channel)}
            onChange={(value) => value && setChannel(parseInt(value, 10))}
            allowDeselect={false}
          />
        </List.Item>
        <List.Item>
          {t(`${S}.stepDriver`)}
          <LiveDriver
            label={t(`${S}.${configured ? 'updateBtn' : 'addBtn'}`)}
            activeLabel={t(`${S}.active`, { rx: current.rx, channel })}
            active={active}
            onEnable={enable}
          />
        </List.Item>
        <List.Item>
          {t(`${S}.stepCheck`)}
          <LiveOnly>
            <MidiActivity />
          </LiveOnly>
        </List.Item>
      </LiveSteps>

      <MoreDetail>
        <GuideList items={t(`${S}.details`, { returnObjects: true })} />
      </MoreDetail>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      live
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}

interface NoteHit {
  channel: number;
  note: number;
  velocity: number;
}

/** Note ons (velocity above 0) in the MIDI monitor stream, newest first */
function useRecentHits(): NoteHit[] {
  const midiData = useConfigStore((state) => state.midiData);
  return React.useMemo(() => {
    const hits: NoteHit[] = [];
    for (let i = midiData.length - 1; i >= 0 && hits.length < RECENT_HITS; i--) {
      const [status, note, velocity] = midiData[i];
      if ((status & 0xf0) === MIDI_NOTE_ON && velocity > 0) {
        hits.push({ channel: (status & 0x0f) + 1, note, velocity });
      }
    }
    return hits;
  }, [midiData]);
}

/** Note numbers the profile's MIDI mappings read on a channel */
function mappedNotes(mappings: proto.IMapping[], channel: number | undefined): Set<number> {
  return new Set(
    mappings.flatMap((m) => {
      const midi = m.input?.midi;
      return midi?.sourceType === proto.MidiInputSourceType.MidiInputSourceType_MIDI &&
        midi.midiNote &&
        midi.midiNote.channel === channel
        ? [midi.midiNote.note]
        : [];
    })
  );
}

function MidiActivity() {
  const { t } = useTranslation();
  const S = 'guides.midi-din.check';
  const connected = useConfigStore((state) => state.connected);
  const device = useConfigStore(findMidiDin);
  const channel = useConfigStore(midiSlotChannel);
  const clearMidi = useConfigStore((state) => state.clearMidi);
  const hits = useRecentHits();
  const mappings = useConfigStore(
    (state) => state.config.profiles?.[state.currentProfile]?.mappings
  );
  const notes = React.useMemo(() => mappedNotes(mappings ?? [], channel), [mappings, channel]);
  const last = hits[0];
  const noteName = (note: number) =>
    GM_DRUM_NOTES.has(note) ? t(`${S}.gm.${note}`) : t(`${S}.unknownNote`);

  const status = !connected
    ? t('guides.common.picoNotConnected')
    : !device
      ? t(`${S}.notAdded`)
      : last
        ? t(`${S}.lastNote`, {
            note: last.note,
            name: noteName(last.note),
            channel: last.channel,
            velocity: last.velocity,
          })
        : t(`${S}.waiting`);

  return (
    <Stack gap="xs">
      <Badge
        size="lg"
        color={connected && device && last ? 'teal' : connected && device ? 'orange' : 'gray'}
        variant="light"
        leftSection={<IconMusic size={16} />}
        style={{ textTransform: 'none' }}
      >
        {status}
      </Badge>
      {last && channel !== undefined && last.channel !== channel && (
        <Alert color="orange" icon={<IconAlertTriangle size={16} />}>
          {t(`${S}.wrongChannel`, { got: last.channel, channel })}
        </Alert>
      )}
      {hits.length > 0 && (
        <>
          <Table withTableBorder withColumnBorders>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t(`${S}.thNote`)}</Table.Th>
                <Table.Th>{t(`${S}.thChannel`)}</Table.Th>
                <Table.Th>{t(`${S}.thVelocity`)}</Table.Th>
                <Table.Th>{t(`${S}.thMapped`)}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {hits.map((hit, i) => (
                <Table.Tr key={i}>
                  <Table.Td>
                    {hit.note} ({noteName(hit.note)})
                  </Table.Td>
                  <Table.Td>{hit.channel}</Table.Td>
                  <Table.Td>{hit.velocity}</Table.Td>
                  <Table.Td>
                    {hit.channel === channel && notes.has(hit.note)
                      ? t(`${S}.mappedYes`)
                      : t(`${S}.mappedNo`)}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Group justify="flex-end">
            <Button
              size="compact-xs"
              variant="subtle"
              color="gray"
              leftSection={<IconTrash size={12} />}
              onClick={clearMidi}
            >
              {t(`${S}.clearBtn`)}
            </Button>
          </Group>
        </>
      )}
    </Stack>
  );
}

// The notes arriving from the kit, and what to check if they don't, shown alongside the test step
export function MidiDinCheck() {
  const { t } = useTranslation();
  const C = 'guides.midi-din.check';
  return (
    <Stack gap="xs">
      <Text size="xs" fw={600} c="dimmed">
        {t(`${C}.title`)}
      </Text>
      <Text size="xs" c="dimmed">
        {t(`${C}.activityDesc`)}
      </Text>
      <MidiActivity />
      <Text size="sm" fw={600} mt="xs">
        {t('guides.common.tipsTitle')}
      </Text>
      <GuideList type="ordered" items={t(`${C}.tips`, { returnObjects: true })} />
    </Stack>
  );
}
