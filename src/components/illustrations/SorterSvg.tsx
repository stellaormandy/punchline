/**
 * SorterSvg.tsx — flat, minimal illustration of a card sorter with bins.
 *
 * Placeholder station illustration for the Room overview. Purely decorative
 * (`aria-hidden`); the accessible name is provided by the surrounding
 * StationFrame. No company names, logos, or trademarks (Requirement 2.6).
 */

import './illustration.css';

export function SorterSvg() {
  return (
    <svg
      className="station-illustration"
      viewBox="0 0 240 180"
      role="presentation"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Body */}
      <rect x="20" y="30" width="200" height="60" rx="14" fill="var(--ill-body)" />
      {/* Feed hopper with a card */}
      <rect
        x="150"
        y="14"
        width="60"
        height="26"
        rx="4"
        fill="var(--ill-manila)"
        stroke="var(--ill-manila-edge)"
        strokeWidth="2"
      />
      {/* Sorting bins below */}
      {[0, 1, 2, 3, 4].map((i) => (
        <rect
          key={`bin${i}`}
          x={28 + i * 38}
          y={100}
          width={30}
          height={56}
          rx={5}
          fill="#ffffff"
          stroke="var(--ill-body-2)"
          strokeWidth="2"
        />
      ))}
      {/* A card dropping into the third bin */}
      <rect x={110} y={110} width={26} height={16} rx={3} fill="var(--ill-accent)" />
    </svg>
  );
}
