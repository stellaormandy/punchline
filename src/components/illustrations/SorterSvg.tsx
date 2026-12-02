/**
 * SorterSvg.tsx — flat, hand-authored illustration of a card sorter.
 *
 * A low body with a feed hopper (holding a card) and a row of pockets/bins
 * along the bottom (the animatable group). Matches the illustration sheet
 * "Sorter". Machine_Palette only, flat fills, no gradients, no trademarks
 * (Requirement 17).
 *
 * Animatable group: `data-anim="sorter-pockets"` — the row of pockets cards
 * fly into. Motion is driven by the station component, not here.
 */

import './illustration.css';
import { MACHINE_PALETTE as P } from './palette.js';
import type { IllustrationProps } from './CpuSvg.js';

export function SorterSvg({ className }: IllustrationProps) {
  const pockets = [0, 1, 2, 3, 4, 5];
  return (
    <svg
      className={['station-illustration', className].filter(Boolean).join(' ')}
      viewBox="0 0 240 150"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Sorter"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Body */}
      <rect x="18" y="34" width="204" height="48" rx="14" fill={P.coolGrey} />
      <rect x="18" y="34" width="204" height="16" rx="8" fill={P.charcoal} />

      {/* Feed hopper with a tan card */}
      <rect x="150" y="18" width="62" height="24" rx="4" fill={P.midGrey} />
      <rect x="158" y="12" width="46" height="18" rx="3" fill={P.tan} stroke={P.midGrey} strokeWidth="1.5" />
      {/* Cards flying from the hopper into the pockets while sorting */}
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={`fly-${i}`}
          data-anim="sorter-fly"
          data-i={i}
          x={166}
          y={14}
          width={30}
          height={14}
          rx={2}
          fill={P.tan}
          stroke={P.midGrey}
          strokeWidth="1.5"
          opacity={0}
        />
      ))}

      {/* Pockets along the bottom — animatable group */}
      <g data-anim="sorter-pockets">
        {pockets.map((i) => (
          <g key={`pocket-${i}`}>
            <rect
              x={26 + i * 33}
              y={92}
              width={26}
              height={48}
              rx={5}
              fill={P.cream}
              stroke={P.midGrey}
              strokeWidth="2"
            />
            {/* a sorted card peeking out of some pockets */}
            {i % 2 === 0 && (
              <rect x={30 + i * 33} y={98} width={18} height={14} rx={2} fill={P.tan} />
            )}
          </g>
        ))}
      </g>
    </svg>
  );
}
