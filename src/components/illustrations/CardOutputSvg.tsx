/**
 * CardOutputSvg.tsx — flat, hand-authored illustration of the punch/output
 * side of the reader/punch cabinet.
 *
 * A small cabinet with an output tray and a fresh tan card emerging. Derived
 * from the reader/punch art (it is the output half). Machine_Palette only,
 * flat fills, no gradients, no trademarks (Requirement 17).
 *
 * Animatable group: `data-anim="output-card"` — the fresh card sliding out.
 * Motion is driven by the station component, not here.
 */

import './illustration.css';
import { MACHINE_PALETTE as P } from './palette.js';
import type { IllustrationProps } from './CpuSvg.js';

export function CardOutputSvg({ className }: IllustrationProps) {
  return (
    <svg
      className={['station-illustration', className].filter(Boolean).join(' ')}
      viewBox="0 0 200 180"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Card output"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Small cabinet */}
      <rect x="28" y="66" width="144" height="98" rx="14" fill={P.coolGrey} />
      {/* Cream face */}
      <rect x="40" y="78" width="120" height="52" rx="8" fill={P.cream} stroke={P.midGrey} strokeWidth="2" />
      {/* Output slot */}
      <rect x="52" y="60" width="96" height="12" rx="6" fill={P.charcoal} />

      {/* Fresh card emerging — animatable group */}
      <g data-anim="output-card">
        <rect x="58" y="24" width="84" height="40" rx="5" fill={P.tan} stroke={P.midGrey} strokeWidth="2" />
        {/* cut top-left corner hint */}
        <path d="M58 34 L68 24 L58 24 Z" fill={P.cream} />
        {/* a couple of punched-hole hints */}
        {[0, 1, 2, 3].map((i) => (
          <rect key={`h-${i}`} x={70 + i * 16} y={32} width={4} height={10} rx={1.5} fill={P.nearBlack} />
        ))}
      </g>

      {/* Output tray */}
      <rect x="40" y="134" width="120" height="20" rx="6" fill={P.midGrey} />
    </svg>
  );
}
