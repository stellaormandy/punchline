/**
 * CpuSvg.tsx — flat, hand-authored illustration of the processor console.
 *
 * A wide, low cabinet with a row of console indicator lights (the animatable
 * group) and a couple of control knobs/buttons. Matches the illustration
 * sheet "CPU". Flat fills only, Machine_Palette only, no gradients, no
 * trademarks / model numbers (Requirement 17).
 *
 * Animatable group: `data-anim="cpu-lights"` — the row of console lights that
 * blink when data moves. Motion is driven by the station component, not here.
 *
 * Decorative at the SVG level; the accessible name is supplied via
 * `role="img"` + `aria-label` so the illustration is self-describing when used
 * standalone, while the surrounding StationFrame still owns the station name.
 */

import './illustration.css';
import { MACHINE_PALETTE as P } from './palette.js';

export interface IllustrationProps {
  className?: string;
}

export function CpuSvg({ className }: IllustrationProps) {
  const lights = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <svg
      className={['station-illustration', className].filter(Boolean).join(' ')}
      viewBox="0 0 280 150"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Processor console"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Wide low cabinet */}
      <rect x="18" y="34" width="244" height="92" rx="14" fill={P.coolGrey} />
      {/* Upright control panel face */}
      <rect x="30" y="22" width="220" height="60" rx="10" fill={P.cream} stroke={P.midGrey} strokeWidth="2" />

      {/* Console lights — animatable group (blink when data moves) */}
      <g data-anim="cpu-lights">
        <rect x="46" y="34" width="188" height="24" rx="6" fill={P.charcoal} />
        {lights.map((i) => (
          <circle
            key={`light-${i}`}
            cx={60 + i * 23}
            cy={46}
            r={6}
            fill={i % 3 === 0 ? P.blue : P.cream}
          />
        ))}
      </g>

      {/* Control knobs / buttons */}
      <rect x="46" y="66" width="80" height="12" rx="6" fill={P.midGrey} />
      <circle cx="176" cy="72" r="8" fill={P.charcoal} />
      <circle cx="204" cy="72" r="8" fill={P.charcoal} />
      <circle cx="232" cy="72" r="8" fill={P.blue} />

      {/* Cabinet base / plinth */}
      <rect x="30" y="112" width="220" height="14" rx="6" fill={P.midGrey} />
    </svg>
  );
}
