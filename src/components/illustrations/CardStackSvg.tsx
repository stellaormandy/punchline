/**
 * CardStackSvg.tsx — flat, minimal illustration of a stack of punch cards.
 *
 * Placeholder station illustration for the Room overview. Purely decorative
 * (`aria-hidden`); the accessible name is provided by the surrounding
 * StationFrame. No company names, logos, or trademarks (Requirement 2.6).
 */

import './illustration.css';

export function CardStackSvg() {
  return (
    <svg
      className="station-illustration"
      viewBox="0 0 240 180"
      role="presentation"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* A fanned stack of manila cards */}
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={`card${i}`}
          x={40 + i * 10}
          y={120 - i * 26}
          width={150}
          height={44}
          rx={6}
          fill="var(--ill-manila)"
          stroke="var(--ill-manila-edge)"
          strokeWidth="2"
          transform={`rotate(${(i - 1.5) * 2} 115 110)`}
        />
      ))}
      {/* Punched holes on the top card */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect
          key={`hole${i}`}
          x={66 + i * 18}
          y={44}
          width={5}
          height={12}
          rx={1.5}
          fill="var(--ill-outline)"
          transform="rotate(3 115 110)"
        />
      ))}
    </svg>
  );
}
