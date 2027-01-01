import { useTranslation } from 'react-i18next';
import { HUB_PORTS } from './usbHubSetup';

const D = 'guides.usb-hub.steps.hub-intro.diagram';

const W = 640;
const MID = W / 2;
const CONTROLLER_W = 132;

function Node({ y, w, h, label }: { y: number; w: number; h: number; label: string }) {
  return (
    <>
      <rect
        x={MID - w / 2}
        y={y}
        width={w}
        height={h}
        rx={8}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      />
      <text x={MID} y={y + 27} fontSize={16} fontWeight="bold" fill="currentColor">
        {label}
      </text>
    </>
  );
}

// What joins two boxes
function Link({ y, label }: { y: number; label: string }) {
  return (
    <>
      <line x1={MID} y1={y} x2={MID} y2={y + 40} stroke="currentColor" strokeWidth={3} />
      <text x={MID + 14} y={y + 25} fontSize={14} fill="currentColor" textAnchor="start">
        {label}
      </text>
    </>
  );
}

// What the guide builds: the console sees several controllers, and a secondary Pico, when
// picked, has the USB socket. Drawn in the text colour on a transparent background, so it follows the
// light / dark theme.
export function UsbHubDiagram({ withHost }: { withHost: boolean }) {
  const { t } = useTranslation();
  const gap = (600 - CONTROLLER_W * HUB_PORTS) / (HUB_PORTS + 1);

  return (
    <svg
      viewBox={`0 0 ${W} ${withHost ? 382 : 210}`}
      role="img"
      aria-label={t('guides.common.imageAlt.usbHubDiagram')}
      style={{ width: '100%', height: 'auto', color: 'var(--mantine-color-text)' }}
      fontFamily="inherit"
      textAnchor="middle"
    >
      <title>{t('guides.common.imageAlt.usbHubDiagram')}</title>

      <Node y={2} w={220} h={42} label={t(`${D}.console`)} />
      <Link y={44} label={t(`${D}.usbCable`)} />

      <Node y={84} w={600} h={122} label={t(`${D}.mainPico`)} />
      {Array.from({ length: HUB_PORTS }, (_, i) => {
        const x = 20 + gap + i * (CONTROLLER_W + gap);
        return (
          <g key={i}>
            <rect
              x={x}
              y={126}
              width={CONTROLLER_W}
              height={62}
              rx={6}
              fill="var(--mantine-color-teal-light)"
            />
            <text
              x={x + CONTROLLER_W / 2}
              y={162}
              fontSize={14}
              fontWeight="bold"
              fill="currentColor"
            >
              {t(`${D}.controller`, { n: i + 1 })}
            </text>
          </g>
        );
      })}

      {withHost && (
        <>
          <Link y={206} label={t(`${D}.wires`)} />
          <Node y={246} w={320} h={42} label={t(`${D}.secondaryPico`)} />
          <Link y={288} label={t(`${D}.socket`)} />
          <text x={MID} y={350} fontSize={14} fill="currentColor">
            {t(`${D}.plugIn`)}
          </text>
        </>
      )}
    </svg>
  );
}
