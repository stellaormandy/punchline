/**
 * TapeStorageSvg.tsx — flat, hand-authored illustration of a tape storage
 * rack: a frame holding a grid of circular tape reels.
 *
 * Matches the illustration sheet "Tape storage rack". Machine_Palette only,
 * flat fills, no gradients, no trademarks (Requirement 17).
 *
 * Animatable group: `data-anim="tape-rack-reels"` — the reels on the rack
 * (a fresh reel can appear / highlight). Motion is driven by the station
 * component, not here.
 */

import './illustration.css';
import { MACHINE_PALETTE as P } from './palette.js';
import type { IllustrationProps } from './CpuSvg.js';

export function TapeStorageSvg({ className }: IllustrationProps) {
  const cols = [0, 1, 2, 3];
  const rows = [0, 1];
  // Four reels per shelf, evenly spaced inside the cream rack (x 26–194),
  // each row centred on its shelf (top shelf y 30–82, bottom shelf y 86–134).
  const startX = 47;
  const startY = 56;
  const dx = 42;
  const dy = 54;
  return (
    <svg
      className={['station-illustration', className].filter(Boolean).join(' ')}
      viewBox="0 0 220 160"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Tape storage rack"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Rack frame */}
      <rect x="16" y="20" width="188" height="124" rx="12" fill={P.coolGrey} />
      <rect x="26" y="30" width="168" height="104" rx="8" fill={P.cream} stroke={P.midGrey} strokeWidth="2" />
      {/* Shelf divider between the two rows */}
      <rect x="26" y="82" width="168" height="4" fill={P.midGrey} />

      {/* Rack reels — animatable group */}
      <g data-anim="tape-rack-reels">
        {rows.map((r) =>
          cols.map((c) => {
            const cx = startX + c * dx;
            const cy = startY + r * dy;
            const dark = (r + c) % 2 === 0;
            return (
              <g key={`reel-${r}-${c}`}>
                <circle cx={cx} cy={cy} r={15} fill={dark ? P.nearBlack : P.tan} />
                <circle cx={cx} cy={cy} r={5} fill={P.cream} />
              </g>
            );
          }),
        )}
      </g>
    </svg>
  );
}
