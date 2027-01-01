import { useTranslation } from 'react-i18next';
import { Box, List, Stack, Table, Text } from '@mantine/core';
import { GuideChoice } from '@/guides/components/GuideChoice';
import { GuidePhoto } from '@/guides/components/GuidePhoto';
import { LivePins } from '@/guides/components/LiveInputs';
import { LiveSteps } from '@/guides/components/LiveSteps';
import { MoreDetail } from '@/guides/components/MoreDetail';
import { StepWorkbench } from '@/guides/components/StepWorkbench';
import { WireTable } from '@/guides/components/WireTable';
import { YdRp2040VrefNote } from '@/guides/components/YdRp2040VrefNote';
import { useGuideChoice } from '@/guides/guideChoices';
import { GuideStepProps } from '@/guides/types';
import { gpPin, IMAGE_ALT } from '../../wiringText';
import { GUITAR_TARGETS, useTargetPin } from '../guitarMappingUtils';
import { PickupSwitchDiagram } from '../PickupSwitchDiagram';

const P = 'guides.direct-pico-guitar.steps.pickup';
const PICKUP_PIN = 27;

// The Precision Bass's is a potentiometer too, with a board on it to take off first
const KINDS = ['pot', 'pbass', 'switch'] as const;

// Resistor-divider readings for a 4-pin 5-way switch (pin1 = 0V, pin2 = 1.65V, pin3 = 3.3V,
// each through 10k). Bridged notches read the average of their two neighbours.
const PICKUP_SWITCH_STEPS = [
  { position: 1, pins: '1', voltage: '0 V', value: '~0' },
  { position: 2, pins: '1 + 2', voltage: '0.83 V', value: '~16384' },
  { position: 3, pins: '2', voltage: '1.65 V', value: '~32768' },
  { position: 4, pins: '2 + 3', voltage: '2.48 V', value: '~49152' },
  { position: 5, pins: '3', voltage: '3.3 V', value: '~65520' },
];

export function PickupStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const pickupPin = useTargetPin(GUITAR_TARGETS.PICKUP_SELECTOR, PICKUP_PIN);
  const pin = gpPin(pickupPin);
  const [kind, setKind] = useGuideChoice<(typeof KINDS)[number]>('guitar-pickup', 'pot');

  const testStep = (
    <List.Item>
      {t(`${P}.stepTest`)}
      <LivePins
        badges={false}
        hint={t('guides.live.moveHint')}
        pins={[
          {
            label: t(`${P}.pickupLabel`),
            target: GUITAR_TARGETS.PICKUP_SELECTOR,
            color: 'orange',
            pin: PICKUP_PIN,
            analog: true,
          },
        ]}
      />
    </List.Item>
  );

  const guideContent = (
    <Stack gap="md">
      <GuideChoice
        label={t(`${P}.kindLabel`)}
        options={KINDS.map((value) => ({ label: t(`${P}.kinds.${value}`), value }))}
        value={kind}
        onChange={setKind}
        hint={t(`${P}.kindHint.${kind}`)}
      />

      {kind === 'switch' ? (
        <LiveSteps>
          <List.Item>
            {t(`${P}.stepFindPins`)}
            <Box my={6} maw={360}>
              <GuidePhoto
                src="/guides/guitar/pickup-switch-pins.jpg"
                alt={t(`${IMAGE_ALT}.pickupSwitchPins`)}
                caption={t(`${P}.switchPinsCaption`)}
              />
            </Box>
          </List.Item>
          <List.Item>
            {t(`${P}.stepSwitchWires`)}
            <Stack gap="xs" mt={6}>
              <WireTable
                heading={t(`${P}.thSwitchPin`)}
                pinHeading={t(`${P}.thConnect`)}
                rows={[
                  { key: '1', wire: t(`${P}.switchPin`, { n: 1 }), pin: t(`${P}.switchTo1`) },
                  { key: '2', wire: t(`${P}.switchPin`, { n: 2 }), pin: t(`${P}.switchTo2`) },
                  { key: '3', wire: t(`${P}.switchPin`, { n: 3 }), pin: t(`${P}.switchTo3`) },
                  { key: 'common', wire: t(`${P}.switchCommon`), pin },
                ]}
              />
              <Box maw={480}>
                <PickupSwitchDiagram pin={pin} />
              </Box>
            </Stack>
          </List.Item>
          {testStep}
        </LiveSteps>
      ) : (
        <LiveSteps>
          {kind === 'pbass' && <List.Item>{t(`${P}.stepRemoveBoard`)}</List.Item>}
          <List.Item>{t(`${P}.stepSignal`, { pin })}</List.Item>
          <List.Item>{t(`${P}.stepOuter`)}</List.Item>
          {testStep}
        </LiveSteps>
      )}

      <MoreDetail>
        {kind === 'switch' && (
          <>
            <Text size="sm">{t(`${P}.detailReadings`)}</Text>
            <Table striped withTableBorder withColumnBorders>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t(`${P}.switchThPosition`)}</Table.Th>
                  <Table.Th>{t(`${P}.switchThPins`)}</Table.Th>
                  <Table.Th>{t(`${P}.switchThVoltage`)}</Table.Th>
                  <Table.Th>{t(`${P}.switchThValue`)}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {PICKUP_SWITCH_STEPS.map((row) => (
                  <Table.Tr key={row.position}>
                    <Table.Td>{row.position}</Table.Td>
                    <Table.Td>{row.pins}</Table.Td>
                    <Table.Td>{row.voltage}</Table.Td>
                    <Table.Td>{row.value}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            <Text size="sm">{t(`${P}.detailResistors`)}</Text>
          </>
        )}
        <Text size="sm">{t(`${P}.detailAnalog`)}</Text>
        <YdRp2040VrefNote />
      </MoreDetail>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${P}.title`)}
      description={t(`${P}.description`)}
      guideContent={guideContent}
      live
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}
