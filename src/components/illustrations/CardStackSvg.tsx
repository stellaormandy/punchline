/**
 * CardStackSvg.tsx — flat, hand-authored illustration of a fanned stack of
 * punch cards.
 *
 * A fanned stack of tan/cream cards with a distinct top card (the animatable
 * group) and printed top-edge hint lines. Matches the illustration sheet
 * "Card stack". Machine_Palette only, flat fills, no gradients, no trademarks
 * (Requirement 17). Punch cards stay tan/cream.
 *
 * Animatable group: `data-anim="cardstack-top"` — the distinct top card.
 * Motion is driven by the station component, not here.
 */

import './illustration.css';
import { MACHINE_PALETTE as P } from './palette.js';
import type { IllustrationProps } from './CpuSvg.js';

export function CardStackSvg({ className }: IllustrationProps) {
  const under = [0, 1, 2];
  return (
    <svg
      className={['station-illustration', className].filter(Boolean).join(' ')}
      viewBox="0 0 200 160"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Card stack"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Fanned cards underneath */}
      {under.map((i) => (
        <rect
          key={`under-${i}`}
          x={30 + i * 8}
          y={108 - i * 20}
          width={132}
          height={40}
          rx={6}
          fill={i % 2 === 0 ? P.tan : P.cream}
          stroke={P.midGrey}
          strokeWidth="2"
          transform={`rotate(${(i - 2) * 3} 100 100)`}
        />
      ))}

      {/* Distinct top card — animatable group */}
      <g data-anim="cardstack-lift">
      <g data-anim="cardstack-top" transform="rotate(3 100 100)">
        <rect x={42} y={34} width={132} height={44} rx={6} fill={P.cream} stroke={P.midGrey} strokeWidth="2" />
        {/* cut top-left corner hint */}
        <path d="M42 44 L52 34 L42 34 Z" fill={P.coolGrey} />
        {/* printed top-edge hint lines */}
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <rect key={`print-${i}`} x={56 + i * 15} y={40} width={9} height={3} rx={1.5} fill={P.midGrey} />
        ))}
        {/* punched holes */}
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <rect key={`hole-${i}`} x={59 + i * 15} y={52} width={4} height={12} rx={1.5} fill={P.nearBlack} />
        ))}
      </g>
      </g>
    </svg>
  );
}
