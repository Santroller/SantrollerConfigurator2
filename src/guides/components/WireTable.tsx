import { useTranslation } from 'react-i18next';
import { PinTable } from './PinTable';

export interface WireRow {
  key: string;
  wire: React.ReactNode;
  pin: string;
}

// Where each wire goes, by what the wire is
export function WireTable({
  heading,
  pinHeading,
  rows,
}: {
  heading: string;
  // Leave out when they all go to the Pico
  pinHeading?: string;
  rows: WireRow[];
}) {
  const { t } = useTranslation();
  return (
    <PinTable
      headings={[heading, pinHeading ?? t('guides.common.thPicoPin')]}
      rows={rows.map(({ key, wire, pin }) => ({ key, cells: [wire, pin] }))}
    />
  );
}
