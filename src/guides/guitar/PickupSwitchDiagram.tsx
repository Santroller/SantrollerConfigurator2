import { useTranslation } from 'react-i18next';
import { IMAGE_ALT } from '../wiringText';

const SIGNAL = 'var(--mantine-color-blue-filled)';
const V3 = 'var(--mantine-color-red-filled)';

// A resistor between one of the switch's pins and a rail, going up to 3V3 or down to GND
function Resistor({ x, up, value }: { x: number; up?: boolean; value: string }) {
  const [start, body, end] = up ? [26, 71, 146] : [206, 231, 326];
  return (
    <g>
      <line x1={x} y1={start} x2={x} y2={end} stroke="currentColor" strokeWidth={2} />
      <rect
        x={x - 10}
        y={body}
        width={20}
        height={50}
        fill="var(--mantine-color-body)"
        stroke="currentColor"
        strokeWidth={2}
      />
      <circle cx={x} cy={up ? start : end} r={4} />
      <text x={x + 18} y={body + 30}>
        {value}
      </text>
    </g>
  );
}

// The resistors around a 4-pin pickup selector switch. Drawn in the text colour, so it follows the
// light / dark theme.
export function PickupSwitchDiagram({ pin }: { pin: string }) {
  const { t } = useTranslation();
  const lugs = [36, 116, 196, 276];
  return (
    <svg
      viewBox="0 0 452 346"
      role="img"
      aria-label={t(`${IMAGE_ALT}.pickupSwitchWiring`)}
      style={{ display: 'block', width: '100%', height: 'auto' }}
      fontFamily="inherit"
      fontSize={15}
      fill="currentColor"
    >
      <line x1={4} y1={26} x2={250} y2={26} stroke={V3} strokeWidth={3} />
      <text x={260} y={31} fontWeight="bold">
        3V3
      </text>
      <line x1={4} y1={326} x2={250} y2={326} stroke="currentColor" strokeWidth={3} />
      <text x={260} y={331} fontWeight="bold">
        GND
      </text>

      <Resistor x={36} value="10kΩ" />
      <Resistor x={116} up value="20kΩ" />
      <Resistor x={116} value="20kΩ" />
      <Resistor x={196} up value="10kΩ" />

      {/* The switch's pins, with the common one going to the Pico */}
      <rect
        x={4}
        y={146}
        width={304}
        height={60}
        rx={8}
        fill="var(--mantine-color-default-hover)"
        stroke="currentColor"
        strokeWidth={2}
      />
      {lugs.map((x, i) => (
        <g key={x}>
          <rect
            x={x - 16}
            y={156}
            width={32}
            height={40}
            rx={6}
            fill={i === 3 ? 'var(--mantine-color-blue-light)' : 'var(--mantine-color-body)'}
            stroke={i === 3 ? SIGNAL : 'currentColor'}
            strokeWidth={2}
          />
          <text x={x} y={182} fontSize={18} fontWeight="bold" textAnchor="middle">
            {i + 1}
          </text>
        </g>
      ))}
      <line x1={293} y1={176} x2={340} y2={176} stroke={SIGNAL} strokeWidth={3} />
      <text x={348} y={181} fontWeight="bold">
        {pin}
      </text>
    </svg>
  );
}
