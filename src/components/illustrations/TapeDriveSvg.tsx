/**
 * TapeDriveSvg.tsx — flat, hand-authored illustration of the tape drive.
 *
 * This is the hero illustration. It recreates the user's flat tape-drive
 * drawing: a cream tall cabinet; a dark charcoal head unit near the top third
 * holding TWO reels (one dark / near-black reel, one tan reel) each with a
 * light hub; a thin latch bar above the reels and a tan bar below them; and a
 * vacuum-column tape — a vertical light-grey channel running down the cabinet
 * with a bold signature-blue tape stripe centred in it.
 *
 * Machine_Palette only, flat fills, no gradients, no fine detail, no
 * trademarks / model numbers (Requirement 17).
 *
 * Animatable groups (driven by the station component, not here):
 *  - `data-anim="tape-reels"`   — the two reels (spin in bursts on save/load)
 *  - `data-anim="tape-vacuum"`  — the blue vacuum-column tape stripe (moves)
 */

import './illustration.css';
import { MACHINE_PALETTE as P } from './palette.js';
import type { IllustrationProps } from './CpuSvg.js';

/** Spokes for a reel, as short lines across the hub. */
function reelSpokes(cx: number, cy: number, outer: number, color: string) {
  return [0, 45, 90, 135].map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    return (
      <line
        key={`spoke-${cx}-${deg}`}
        x1={cx - outer * dx}
        y1={cy - outer * dy}
        x2={cx + outer * dx}
        y2={cy + outer * dy}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    );
  });
}

export function TapeDriveSvg({ className }: IllustrationProps) {
  return (
    <svg
      className={['station-illustration', className].filter(Boolean).join(' ')}
      viewBox="0 0 240 280"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Tape drive"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Wide cream cabinet */}
      <rect x="12" y="12" width="216" height="256" rx="16" fill={P.cream} stroke={P.midGrey} strokeWidth="2" />

      {/* Dark charcoal head unit near the top (~top third) */}
      <rect x="12" y="12" width="216" height="104" rx="16" fill={P.charcoal} />
      {/* square off the lower corners of the head unit so only the top is rounded */}
      <rect x="12" y="78" width="216" height="38" fill={P.charcoal} />

      {/* Thin latch bar above the reels */}
      <rect x="44" y="24" width="152" height="8" rx="4" fill={P.midGrey} />

      {/* Reels — animatable group (one near-black, one tan, each a light hub) */}
      <g data-anim="tape-reels">
        <g data-anim="reel" data-reel="left">
          <circle cx="80" cy="64" r="30" fill={P.nearBlack} />
          {reelSpokes(80, 64, 25, P.charcoal)}
          <circle cx="80" cy="64" r="10" fill={P.cream} />
        </g>
        <g data-anim="reel" data-reel="right">
          <circle cx="160" cy="64" r="30" fill={P.tan} />
          {reelSpokes(160, 64, 25, P.midGrey)}
          <circle cx="160" cy="64" r="10" fill={P.cream} />
        </g>
      </g>

      {/* Tan bar below the reels (the read/write head) */}
      <rect x="40" y="100" width="160" height="10" rx="5" fill={P.tan} />

      {/* Two vacuum columns (light cool-grey channels), one under each reel */}
      <rect x="68" y="122" width="24" height="132" rx="8" fill={P.coolGrey} />
      <rect x="148" y="122" width="24" height="132" rx="8" fill={P.coolGrey} />

      {/* Vacuum-column tape loops — animatable group (bold signature blue) */}
      <g data-anim="tape-vacuum">
        <rect x="76" y="128" width="8" height="120" rx="4" fill={P.blue} />
        <rect x="156" y="128" width="8" height="120" rx="4" fill={P.blue} />
      </g>

      {/* Cabinet base / plinth */}
      <rect x="28" y="256" width="184" height="10" rx="5" fill={P.midGrey} />
    </svg>
  );
}
