import React from 'react';

// Fret LED colours, in neck order
const LEDS = ['#2f9e44', '#e03131', '#f0b400', '#1c7ed6', '#f76707'];
const X0 = 70;
const DX = 140;
const RAIL_LEFT = X0 - 30;
const RAIL_RIGHT = X0 + DX * (LEDS.length - 1) + 40;
const TOP = 50;
const BOTTOM = 350;

// Drawn in the text colour on a transparent background, so it follows the light / dark theme.
// It has no words in it, only pin and part names, so there's nothing to translate.
export function InlineLedSchematic({ title }: { title: string }) {
  return (
    <svg
      viewBox="0 0 710 385"
      role="img"
      aria-label={title}
      style={{ width: '100%', height: 'auto', color: 'var(--mantine-color-text)' }}
      fontFamily="inherit"
    >
      <title>{title}</title>
      <g stroke="currentColor" strokeWidth={2} fill="none" strokeLinecap="round">
        <line x1={RAIL_LEFT} y1={TOP} x2={RAIL_RIGHT} y2={TOP} />
        <line x1={RAIL_LEFT} y1={BOTTOM} x2={RAIL_RIGHT} y2={BOTTOM} />
        {LEDS.map((colour, i) => {
          const x = X0 + DX * i;
          return (
            <g key={colour}>
              <circle cx={x} cy={TOP} r={3.5} fill="currentColor" />
              {/* Resistor */}
              <line x1={x} y1={TOP} x2={x} y2={75} />
              <rect x={x - 9} y={75} width={18} height={40} />
              <line x1={x} y1={115} x2={x} y2={140} />
              {/* LED, anode up */}
              <path d={`M${x - 13} 140 L${x + 13} 140 L${x} 162 Z`} fill={colour} />
              <line x1={x - 13} y1={162} x2={x + 13} y2={162} />
              {[146, 155].map((y) => (
                <path
                  key={y}
                  d={`M${x + 16} ${y} l10 -8 M${x + 26} ${y - 8} l-5 0 M${x + 26} ${y - 8} l0 5`}
                  stroke={colour}
                />
              ))}
              {/* Fret pin tap */}
              <line x1={x} y1={162} x2={x} y2={255} />
              <circle cx={x} cy={200} r={3.5} fill="currentColor" />
              <line x1={x} y1={200} x2={x + 30} y2={200} />
              {/* Fret switch to GND */}
              <circle cx={x} cy={258} r={3} />
              <circle cx={x} cy={298} r={3} />
              <line x1={x} y1={261} x2={x + 16} y2={294} />
              <line x1={x} y1={301} x2={x} y2={BOTTOM} />
              <circle cx={x} cy={BOTTOM} r={3.5} fill="currentColor" />
            </g>
          );
        })}
      </g>
      <g fill="currentColor" fontSize={14}>
        <text x={RAIL_LEFT} y={TOP - 12} fontWeight="bold">
          3V3 (Pin 36)
        </text>
        <text x={RAIL_LEFT} y={BOTTOM + 24} fontWeight="bold">
          GND
        </text>
        {LEDS.map((colour, i) => {
          const x = X0 + DX * i;
          return (
            <React.Fragment key={colour}>
              <text x={x + 14} y={100} fontSize={13}>
                R
              </text>
              <text x={x + 34} y={205} fontSize={13}>
                GP
              </text>
            </React.Fragment>
          );
        })}
      </g>
    </svg>
  );
}
