/**
 * CardReaderSvg.tsx — flat, hand-authored illustration of the card
 * reader/punch cabinet.
 *
 * Two side-by-side bins/hoppers with small card stacks resting on top, a flat
 * cabinet below. Matches the illustration sheet "Card reader/punch".
 * Machine_Palette only, flat fills, no gradients, no trademarks (Requirement 17).
 *
 * Animatable group: `data-anim="reader-scan"` — the reading-window scan line.
 * Motion is driven by the station component, not here.
 */

import './illustration.css';
import { MACHINE_PALETTE as P } from './palette.js';
import type { IllustrationProps } from './CpuSvg.js';

export function CardReaderSvg({ className }: IllustrationProps) {
  return (
    <svg
      className={['station-illustration', className].filter(Boolean).join(' ')}
      viewBox="0 0 280 150"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Card reader"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Wide cabinet */}
      <rect x="20" y="52" width="240" height="78" rx="14" fill={P.coolGrey} />
      {/* Cream face panel */}
      <rect x="32" y="62" width="216" height="46" rx="8" fill={P.cream} stroke={P.midGrey} strokeWidth="2" />

      {/* Reading window with a scan line — animatable group */}
      <g data-anim="reader-scan">
        <rect x="104" y="72" width="72" height="26" rx="5" fill={P.charcoal} />
        <rect x="112" y="83" width="56" height="4" rx="2" fill={P.blue} />
      </g>

      {/* Two side-by-side hoppers/bins with small card stacks on top */}
      {[52, 188].map((bx, bi) => (
        <g key={`hopper-${bi}`}>
          {/* hopper walls */}
          <rect x={bx} y="34" width="40" height="24" rx="4" fill={P.midGrey} />
          {/* small stack of tan cards resting in the hopper */}
          <rect x={bx + 5} y="26" width="30" height="14" rx="2" fill={P.tan} stroke={P.midGrey} strokeWidth="1.5" />
          <rect
            data-anim={bi === 0 ? 'reader-in-card' : 'reader-out-card'}
            x={bx + 7}
            y="20"
            width="26"
            height="12"
            rx="2"
            fill={P.cream}
            stroke={P.midGrey}
            strokeWidth="1.5"
          />
        </g>
      ))}

      {/* Base / plinth */}
      <rect x="32" y="116" width="216" height="12" rx="5" fill={P.midGrey} />
    </svg>
  );
}
