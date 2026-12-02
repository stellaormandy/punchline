/**
 * KeypunchSvg.tsx — flat, hand-authored illustration of a desk-style keypunch.
 *
 * A desk body with a keyboard area (grid of small keys) and a card resting in
 * the punch station (the animatable group). Matches the illustration sheet
 * "Keypunch". Machine_Palette only, flat fills, no gradients, no trademarks
 * (Requirement 17).
 *
 * Animatable group: `data-anim="keypunch-card"` — the card on the punch track.
 * Motion is driven by the station component, not here.
 */

import './illustration.css';
import { MACHINE_PALETTE as P } from './palette.js';
import type { IllustrationProps } from './CpuSvg.js';

export function KeypunchSvg({ className }: IllustrationProps) {
  const keyCols = [0, 1, 2, 3, 4, 5, 6];
  const keyRows = [0, 1, 2];
  return (
    <svg
      className={['station-illustration', className].filter(Boolean).join(' ')}
      viewBox="0 0 220 200"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Keypunch"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Desk body */}
      <rect x="20" y="78" width="180" height="104" rx="16" fill={P.coolGrey} />
      {/* Punch station deck (cream) along the top */}
      <rect x="20" y="78" width="180" height="34" rx="12" fill={P.cream} stroke={P.midGrey} strokeWidth="2" />

      {/* Card in the punch station — animatable group */}
      <g data-anim="keypunch-card">
        <rect x="52" y="40" width="130" height="44" rx="5" fill={P.tan} stroke={P.midGrey} strokeWidth="2" />
        {/* cut top-left corner hint */}
        <path d="M52 50 L62 40 L52 40 Z" fill={P.cream} />
        {/* punched-hole hints along the top edge */}
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <rect key={`kh-${i}`} x={66 + i * 16} y={50} width={4} height={10} rx={1.5} fill={P.nearBlack} />
        ))}
      </g>

      {/* Keyboard area — grid of small keys */}
      <rect x="48" y="118" width="124" height="54" rx="8" fill={P.charcoal} />
      {keyRows.map((r) =>
        keyCols.map((c) => (
          <rect
            key={`key-${r}-${c}`}
            data-anim="key"
            x={56 + c * 16}
            y={126 + r * 15}
            width={11}
            height={11}
            rx={2.5}
            fill={P.cream}
          />
        )),
      )}
    </svg>
  );
}
