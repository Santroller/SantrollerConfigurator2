import { useTranslation } from 'react-i18next';
import { HUB_PORTS } from './usbHubSetup';

const D = 'guides.usb-hub.steps.hub-intro.diagram';

const W = 640;
const MID = W / 2;
const HUB = 'var(--mantine-color-teal-light)';
const HOST = 'var(--mantine-color-grape-light)';

function Box({
  x,
  y,
  w,
  h,
  fill = 'none',
  dashed,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  dashed?: boolean;
}) {
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={8}
      fill={fill}
      stroke="currentColor"
      strokeWidth={2}
      strokeDasharray={dashed ? '6 5' : undefined}
    />
  );
}

// What the guide builds: the console sees a hub on the main Pico with a profile on each port, and a
// secondary Pico, when picked, reads USB devices for it over I2C. Drawn in the text colour on a
// transparent background, so it follows the light / dark theme.
export function UsbHubDiagram({ withHost }: { withHost: boolean }) {
  const { t } = useTranslation();
  const ports = Array.from({ length: HUB_PORTS }, (_, i) => i + 1);
  const portW = 124;
  const portGap = (560 - portW * HUB_PORTS) / (HUB_PORTS - 1);
  const i2c = ['SDA', 'SCL', 'GND', 'VBUS'];
  const devices = [t(`${D}.receiver`), t(`${D}.auth`), t(`${D}.controllers`)];
  const devW = 184;
  const devGap = (600 - devW * devices.length) / (devices.length - 1);

  return (
    <svg
      viewBox={`0 0 ${W} 560`}
      role="img"
      aria-label={t('guides.common.imageAlt.usbHubDiagram')}
      style={{ width: '100%', height: 'auto', color: 'var(--mantine-color-text)' }}
      fontFamily="inherit"
      textAnchor="middle"
    >
      <title>{t('guides.common.imageAlt.usbHubDiagram')}</title>

      {/* Console */}
      <Box x={MID - 130} y={10} w={260} h={56} />
      <text x={MID} y={34} fontSize={16} fontWeight="bold" fill="currentColor">
        {t(`${D}.console`)}
      </text>
      <text x={MID} y={54} fontSize={12} fill="currentColor">
        {t(`${D}.consoleModes`)}
      </text>

      {/* USB to the console */}
      <line x1={MID} y1={66} x2={MID} y2={112} stroke="currentColor" strokeWidth={3} />
      <text
        x={MID + 12}
        y={86}
        fontSize={13}
        fontWeight="bold"
        fill="currentColor"
        textAnchor="start"
      >
        USB
      </text>
      <text x={MID + 12} y={102} fontSize={12} fill="currentColor" textAnchor="start">
        {t(`${D}.usbLink`)}
      </text>

      {/* Main Pico */}
      <Box x={20} y={112} w={600} h={190} />
      <text x={36} y={136} fontSize={16} fontWeight="bold" fill="currentColor" textAnchor="start">
        {t(`${D}.mainPico`)}
      </text>
      <Box x={40} y={148} w={560} h={92} fill={HUB} />
      <text x={56} y={170} fontSize={13} fontWeight="bold" fill="currentColor" textAnchor="start">
        {t(`${D}.hub`)}
      </text>
      {ports.map((port, i) => {
        const x = 40 + i * (portW + portGap);
        return (
          <g key={port}>
            <rect
              x={x + 8}
              y={182}
              width={portW - 16}
              height={46}
              rx={6}
              fill="var(--mantine-color-body)"
              stroke="currentColor"
              strokeWidth={1.5}
            />
            <text x={x + portW / 2} y={201} fontSize={12} fontWeight="bold" fill="currentColor">
              {t(`${D}.port`, { n: port })}
            </text>
            <text x={x + portW / 2} y={219} fontSize={12} fill="currentColor">
              {t(`${D}.profile`, { n: port })}
            </text>
          </g>
        );
      })}
      <text x={MID} y={270} fontSize={12} fill="currentColor">
        {t(`${D}.mainInputs`)}
      </text>
      <text x={MID} y={288} fontSize={12} fill="currentColor">
        {t(`${D}.mainNoHost`)}
      </text>

      {/* Everything below is the secondary Pico, faded when it isn't picked */}
      <g opacity={withHost ? 1 : 0.35}>
        {i2c.map((name, i) => {
          const x = MID - 99 + i * 66;
          return (
            <g key={name}>
              <line
                x1={x}
                y1={302}
                x2={x}
                y2={352}
                stroke="currentColor"
                strokeWidth={2}
                strokeDasharray={withHost ? undefined : '4 4'}
              />
              {/* Each label sits on its own wire */}
              <rect x={x - 22} y={319} width={44} height={16} fill="var(--mantine-color-body)" />
              <text x={x} y={331} fontSize={11} fill="currentColor">
                {name}
              </text>
            </g>
          );
        })}
        <text x={MID + 132} y={331} fontSize={12} fill="currentColor" textAnchor="start">
          {t(`${D}.i2c`)}
        </text>

        <Box x={110} y={352} w={420} h={98} dashed={!withHost} />
        <text
          x={126}
          y={376}
          fontSize={16}
          fontWeight="bold"
          fill="currentColor"
          textAnchor="start"
        >
          {t(`${D}.secondaryPico`)}
        </text>
        {!withHost && (
          <text
            x={514}
            y={376}
            fontSize={12}
            fontWeight="bold"
            fill="currentColor"
            textAnchor="end"
          >
            {t(`${D}.optional`)}
          </text>
        )}
        <Box x={130} y={388} w={380} h={48} fill={HOST} dashed={!withHost} />
        <text x={MID} y={408} fontSize={13} fontWeight="bold" fill="currentColor">
          {t(`${D}.usbHost`)}
        </text>
        <text x={MID} y={426} fontSize={12} fill="currentColor">
          {t(`${D}.usbHostDesc`)}
        </text>

        {/* The USB socket, and what goes in it */}
        <line
          x1={MID}
          y1={450}
          x2={MID}
          y2={478}
          stroke="currentColor"
          strokeWidth={3}
          strokeDasharray={withHost ? undefined : '4 4'}
        />
        <line
          x1={20 + devW / 2}
          y1={478}
          x2={W - 20 - devW / 2}
          y2={478}
          stroke="currentColor"
          strokeWidth={2}
          strokeDasharray={withHost ? undefined : '4 4'}
        />
        {devices.map((label, i) => {
          const x = 20 + i * (devW + devGap);
          return (
            <g key={label}>
              <line
                x1={x + devW / 2}
                y1={478}
                x2={x + devW / 2}
                y2={500}
                stroke="currentColor"
                strokeWidth={2}
                strokeDasharray={withHost ? undefined : '4 4'}
              />
              <Box x={x} y={500} w={devW} h={44} dashed={!withHost} />
              <text x={x + devW / 2} y={527} fontSize={12} fill="currentColor">
                {label}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
