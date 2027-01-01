import { useTranslation } from 'react-i18next';
import { Stack, Text } from '@mantine/core';
import { SignalLabel } from '../components/SignalLabel';
import { WireTable } from '../components/WireTable';
import { pinWithLabel } from '../wiringText';
import { UsbSocketDiagram } from './UsbSocketDiagram';

// Where a USB socket's wires go on the Pico, for every guide that adds one
export function UsbPortWires({
  dp,
  dm,
  power = pinWithLabel(40, 'VBUS'),
  pinHeading,
}: {
  // The pins D+ and D- go to, as they're shown
  dp: string;
  dm: string;
  // For one that isn't powered by the Pico
  power?: string;
  // For one that isn't on the main Pico
  pinHeading?: string;
}) {
  const { t } = useTranslation();
  const ground = pinWithLabel(38, 'GND');
  const S = 'guides.usb-host.steps.usb-wiring';
  return (
    <Stack gap="sm" my={6}>
      <WireTable
        heading={t(`${S}.thWire`)}
        pinHeading={pinHeading}
        rows={(
          [
            ['red', power],
            ['black', ground],
            ['green', dp],
            ['white', dm],
          ] as const
        ).map(([colour, pin]) => ({
          key: colour,
          wire: <SignalLabel colour={colour}>{t(`${S}.wires.${colour}`)}</SignalLabel>,
          pin,
        }))}
      />
      <UsbSocketDiagram power={power} ground={ground} dp={dp} dm={dm} />
      <Text size="xs" c="dimmed">
        {t(`${S}.cableCaption`)}
      </Text>
    </Stack>
  );
}
