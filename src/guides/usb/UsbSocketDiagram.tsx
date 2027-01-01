import { useTranslation } from 'react-i18next';
import { SWATCH } from '../components/SignalLabel';
import { IMAGE_ALT } from '../wiringText';

const TOP = 34;
const ROW = 32;
const SOCKET_W = 92;
const WIRE_END = 150;

// A USB socket's four contacts, in order, each wired to where it goes. The outline behind each wire
// keeps the black and white ones visible in both the light and dark themes.
export function UsbSocketDiagram({
  power,
  ground,
  dp,
  dm,
}: {
  power: string;
  ground: string;
  dp: string;
  dm: string;
}) {
  const { t } = useTranslation();
  const contacts = [
    { name: '5V', colour: 'red', to: power },
    { name: 'D-', colour: 'white', to: dm },
    { name: 'D+', colour: 'green', to: dp },
    { name: 'GND', colour: 'black', to: ground },
  ] as const;
  // Only as wide as its longest label, so the text isn't shrunk to fit on a phone
  const width = WIRE_END + 20 + 7.5 * Math.max(...contacts.map(({ to }) => to.length));
  const height = TOP + ROW * contacts.length + 2;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={t(`${IMAGE_ALT}.usbHostCable`)}
      style={{ display: 'block', width: '100%', maxWidth: width, height: 'auto' }}
      fontFamily="inherit"
      fontSize={15}
      fill="currentColor"
    >
      <text x={2 + SOCKET_W / 2} y={20} fontWeight="bold" textAnchor="middle">
        {t('guides.usb-host.steps.usb-wiring.socket')}
      </text>
      <rect
        x={2}
        y={TOP}
        width={SOCKET_W}
        height={ROW * contacts.length}
        rx={8}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      />
      {contacts.map(({ name, colour, to }, i) => {
        const y = TOP + ROW * (i + 0.5);
        return (
          <g key={name}>
            <text x={12} y={y + 5} fill="var(--mantine-color-dimmed)">
              {i + 1}
            </text>
            <text x={SOCKET_W - 10} y={y + 5} textAnchor="end">
              {name}
            </text>
            <line
              x1={SOCKET_W + 3}
              y1={y}
              x2={WIRE_END}
              y2={y}
              stroke="var(--mantine-color-gray-6)"
              strokeWidth={6}
            />
            <line
              x1={SOCKET_W + 3}
              y1={y}
              x2={WIRE_END - 1}
              y2={y}
              stroke={SWATCH[colour]}
              strokeWidth={4}
            />
            <text x={WIRE_END + 12} y={y + 5}>
              {to}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
