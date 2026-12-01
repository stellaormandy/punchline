/**
 * PrinterSvg.tsx — flat, hand-authored illustration of a line printer.
 *
 * A wide printer body with a paper sheet/strip feeding out (the animatable
 * group) and a signature-blue accent detail. Matches the illustration sheet
 * "Printer". Machine_Palette only, flat fills, no gradients, no trademarks
 * (Requirement 17).
 *
 * Animatable group: `data-anim="printer-paper"` — the fan-fold paper that
 * scrolls as lines print. Motion is driven by the station component, not here.
 */

import './illustration.css';
import { MACHINE_PALETTE as P } from './palette.js';
import type { IllustrationProps } from './CpuSvg.js';

export function PrinterSvg({ className }: IllustrationProps) {
  const lines = [0, 1, 2, 3];
  return (
    <svg
      className={['station-illustration', className].filter(Boolean).join(' ')}
      viewBox="0 0 240 180"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Printer"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Printer body */}
      <rect x="26" y="92" width="188" height="72" rx="16" fill={P.coolGrey} />
      {/* Top lid / platen cover */}
      <rect x="26" y="92" width="188" height="20" rx="10" fill={P.charcoal} />
      {/* Blue accent control strip */}
      <rect x="40" y="138" width="90" height="12" rx="6" fill={P.blue} />
      <circle cx="196" cy="144" r="7" fill={P.blue} />

      {/* Paper strip feeding out — animatable group */}
      <g data-anim="printer-paper">
        <rect x="64" y="18" width="112" height="86" rx="4" fill={P.cream} stroke={P.midGrey} strokeWidth="2" />
        {/* tractor-feed holes down each edge */}
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={`lph-${i}`} cx={70} cy={28 + i * 16} r={2} fill={P.midGrey} />
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={`rph-${i}`} cx={170} cy={28 + i * 16} r={2} fill={P.midGrey} />
        ))}
        {/* printed lines */}
        {lines.map((i) => (
          <rect
            key={`line-${i}`}
            x={82}
            y={30 + i * 16}
            width={i === lines.length - 1 ? 44 : 76}
            height={5}
            rx={2.5}
            fill={P.charcoal}
          />
        ))}
      </g>
    </svg>
  );
}
