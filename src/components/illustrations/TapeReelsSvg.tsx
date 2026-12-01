/**
 * TapeReelsSvg.tsx — flat, minimal illustration of a tape-drive cabinet.
 *
 * Placeholder station illustration for the Room overview. Purely decorative
 * (`aria-hidden`); the accessible name is provided by the surrounding
 * StationFrame. No company names, logos, or trademarks (Requirement 2.6).
 *
 * The reel-spin animation that reacts to saves/loads is wired by the Tape
 * drives station in a later task; this placeholder is static.
 */

import './illustration.css';

export function TapeReelsSvg() {
  return (
    <svg
      className="station-illustration"
      viewBox="0 0 240 180"
      role="presentation"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Tall cabinet */}
      <rect x="40" y="16" width="160" height="148" rx="16" fill="var(--ill-body)" />
      {/* Two reels */}
      {[82, 158].map((cx) => (
        <g key={`reel${cx}`}>
          <circle cx={cx} cy="78" r="30" fill="#ffffff" stroke="var(--ill-body-2)" strokeWidth="3" />
          <circle cx={cx} cy="78" r="8" fill="var(--ill-dark)" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <line
              key={`${cx}-${deg}`}
              x1={cx}
              y1="78"
              x2={cx + 24 * Math.cos((deg * Math.PI) / 180)}
              y2={78 + 24 * Math.sin((deg * Math.PI) / 180)}
              stroke="var(--ill-body-2)"
              strokeWidth="2"
            />
          ))}
        </g>
      ))}
      {/* Control strip */}
      <rect x="56" y="126" width="128" height="22" rx="8" fill="var(--ill-body-2)" />
      <circle cx="72" cy="137" r="5" fill="var(--ill-accent)" />
    </svg>
  );
}
