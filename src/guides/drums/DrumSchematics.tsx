import { useTranslation } from 'react-i18next';
import { SWATCH } from '../components/SignalLabel';
import { IMAGE_ALT, WireColour } from '../wiringText';

const RED = 'var(--mantine-color-red-filled)';
const SIGNAL = 'var(--mantine-color-blue-filled)';
// A kick pedal has no colour of its own, and a black wire would look like ground
const KICK = 'var(--mantine-color-grape-6)';
const padColour = (colour?: WireColour) => (colour ? SWATCH[colour] : KICK);

// The resistor and diode across a piezo. The diode's striped end is at the top, on the red wire. Drawn in the
// text colour, so it follows the light / dark theme.
export function PiezoSchematic({ piezo, signal }: { piezo: string; signal: string }) {
  const { t } = useTranslation();
  const TOP = 30;
  const BOTTOM = 170;
  const MID = (TOP + BOTTOM) / 2;
  return (
    <svg
      viewBox="0 0 460 190"
      role="img"
      aria-label={t(`${IMAGE_ALT}.piezoSchematic`)}
      style={{ display: 'block', width: '100%', maxWidth: 460, height: 'auto' }}
      fontFamily="inherit"
      fontSize={15}
      fill="currentColor"
    >
      <g stroke="currentColor" strokeWidth={2} fill="none">
        <path d={`M60 ${MID + 26} V${BOTTOM} H330`} />
        <path d={`M60 ${MID - 26} V${TOP} H330`} stroke={RED} />
        <circle cx={60} cy={MID} r={26} />
        <circle cx={60} cy={MID} r={14} />

        <path d={`M160 ${TOP} V${BOTTOM}`} />
        <rect x={150} y={MID - 25} width={20} height={50} fill="var(--mantine-color-body)" />

        <path d={`M260 ${TOP} V${BOTTOM}`} />
        <path d={`M246 ${MID + 12} H274 L260 ${MID - 12} Z`} fill="currentColor" />
        <path d={`M240 ${MID - 6} L246 ${MID - 12} H274 L280 ${MID - 18}`} strokeWidth={3} />
      </g>
      {[160, 260].map((x) => (
        <g key={x}>
          <circle cx={x} cy={TOP} r={4} />
          <circle cx={x} cy={BOTTOM} r={4} />
        </g>
      ))}
      <text x={94} y={MID + 5}>
        {piezo}
      </text>
      <text x={178} y={MID + 5}>
        1MΩ
      </text>
      <text x={286} y={MID + 5}>
        3.3V
      </text>
      <text x={340} y={TOP + 5} fontWeight="bold">
        {signal}
      </text>
      <text x={340} y={BOTTOM + 5} fontWeight="bold">
        GND
      </text>
    </svg>
  );
}

export interface SchematicPad {
  key: string;
  label: string;
  colour?: WireColour;
  // The chip's pin for it, or the Pico's when it isn't on the chip
  chipPin?: string;
  picoPin?: string;
}

const ROW = 30;
const TOP = 32;
const PAD_W = 150;
const CHIP_X = 220;
const CHIP_W = 150;
const PICO_X = 460;
const PICO_W = 178;
const WIDTH = PICO_X + PICO_W + 2;

function Box({ x, w, rows, label }: { x: number; w: number; rows: number; label: string }) {
  return (
    <>
      <text x={x + w / 2} y={20} fontWeight="bold" textAnchor="middle">
        {label}
      </text>
      <rect
        x={x}
        y={TOP}
        width={w}
        height={rows * ROW}
        rx={8}
        fill="var(--mantine-color-default-hover)"
        stroke="currentColor"
        strokeWidth={2}
      />
    </>
  );
}

/**
 * Where every wire goes: the piezos into the chip, the ones it has no room for past it to the Pico, the chip
 * to the Pico, and a kick pedal that's a switch.
 */
export function DrumWiringSchematic({
  chip,
  pads,
  kickSwitch,
}: {
  chip: {
    name: string;
    wires: { name: string; pin: string; kind: 'power' | 'ground' | 'signal' }[];
  };
  pads: SchematicPad[];
  kickSwitch?: { label: string; pin: string; ground: string };
}) {
  const { t } = useTranslation();
  const onChip = pads.filter((pad) => pad.chipPin);
  const direct = pads.filter((pad) => !pad.chipPin);
  const chipRows = Math.max(onChip.length, chip.wires.length);
  const rows = chipRows + (direct.length ? direct.length + 0.5 : 0) + (kickSwitch ? 2.5 : 0);
  const rowY = (row: number) => TOP + ROW * (row + 0.5);
  const directY = (i: number) => rowY(chipRows + 0.5 + i);
  const kickY = rowY(rows - 2);
  const wireColour = { power: RED, ground: 'currentColor', signal: SIGNAL };

  const pad = ({ key, label, colour }: SchematicPad, y: number, end: number) => (
    <g key={key}>
      <rect
        x={2}
        y={y - 12}
        width={PAD_W - 2}
        height={24}
        rx={6}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
      />
      <circle cx={16} cy={y} r={6} fill={padColour(colour)} />
      <text x={28} y={y + 5}>
        {label}
      </text>
      <line x1={PAD_W} y1={y} x2={end} y2={y} stroke={padColour(colour)} strokeWidth={3} />
    </g>
  );

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${TOP + rows * ROW + 2}`}
      role="img"
      aria-label={t(`${IMAGE_ALT}.drumWiringSchematic`)}
      style={{ display: 'block', width: '100%', maxWidth: WIDTH, height: 'auto' }}
      fontFamily="inherit"
      fontSize={14}
      fill="currentColor"
    >
      <Box x={CHIP_X} w={CHIP_W} rows={chipRows} label={chip.name} />
      <Box x={PICO_X} w={PICO_W} rows={rows} label="Pico" />

      {onChip.map((p, i) => (
        <g key={p.key}>
          {pad(p, rowY(i), CHIP_X)}
          <text x={CHIP_X + 10} y={rowY(i) + 5}>
            {p.chipPin}
          </text>
        </g>
      ))}
      {chip.wires.map(({ name, pin, kind }, i) => (
        <g key={name}>
          <text x={CHIP_X + CHIP_W - 10} y={rowY(i) + 5} textAnchor="end">
            {name}
          </text>
          <line
            x1={CHIP_X + CHIP_W}
            y1={rowY(i)}
            x2={PICO_X}
            y2={rowY(i)}
            stroke={wireColour[kind]}
            strokeWidth={3}
          />
          <text x={PICO_X + 10} y={rowY(i) + 5}>
            {pin}
          </text>
        </g>
      ))}
      {direct.map((p, i) => (
        <g key={p.key}>
          {pad(p, directY(i), PICO_X)}
          <text x={PICO_X + 10} y={directY(i) + 5}>
            {p.picoPin}
          </text>
        </g>
      ))}

      {kickSwitch && (
        <g>
          <rect
            x={2}
            y={kickY - 12}
            width={PAD_W - 2}
            height={ROW + 24}
            rx={6}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
          />
          <text x={12} y={kickY + ROW / 2 + 5}>
            {kickSwitch.label}
          </text>
          {/* A switch joining the two wires */}
          <g stroke="currentColor" strokeWidth={2} fill="none">
            <path
              d={`M${PAD_W} ${kickY} H128 V${kickY + 7} M128 ${kickY + ROW - 7} V${kickY + ROW} H${PAD_W}`}
            />
            <path d={`M128 ${kickY + ROW - 7} L117 ${kickY + 8}`} />
          </g>
          <line x1={PAD_W} y1={kickY} x2={PICO_X} y2={kickY} stroke={SIGNAL} strokeWidth={3} />
          <line
            x1={PAD_W}
            y1={kickY + ROW}
            x2={PICO_X}
            y2={kickY + ROW}
            stroke="currentColor"
            strokeWidth={3}
          />
          <text x={PICO_X + 10} y={kickY + 5}>
            {kickSwitch.pin}
          </text>
          <text x={PICO_X + 10} y={kickY + ROW + 5}>
            {kickSwitch.ground}
          </text>
        </g>
      )}
    </svg>
  );
}
