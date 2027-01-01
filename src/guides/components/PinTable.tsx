import { Table } from '@mantine/core';

export interface PinTableRow {
  key: string;
  cells: React.ReactNode[];
}

// What goes where, for wiring that takes more than a wire and a pin to name
export function PinTable({ headings, rows }: { headings: string[]; rows: PinTableRow[] }) {
  return (
    <Table striped withTableBorder>
      <Table.Thead>
        <Table.Tr>
          {headings.map((heading) => (
            <Table.Th key={heading}>{heading}</Table.Th>
          ))}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map(({ key, cells }) => (
          <Table.Tr key={key}>
            {cells.map((cell, i) => (
              <Table.Td key={i}>{cell}</Table.Td>
            ))}
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}
