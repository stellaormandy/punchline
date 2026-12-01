/**
 * KeypunchSvg.tsx — flat, minimal illustration of a card-punching machine.
 *
 * Placeholder station illustration for the Room overview. Purely decorative
 * (`aria-hidden`); the accessible name is provided by the surrounding
 * StationFrame. No company names, logos, or trademarks (Requirement 2.6).
 */

import './illustration.css';

export function KeypunchSvg() {
  return (
    <svg
      className="station-illustration"
      viewBox="0 0 240 180"
      role="presentation"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Desk body */}
      <rect x="20" y="60" width="200" height="100" rx="14" fill="var(--ill-body)" />
      <rect x="20" y="60" width="200" height="24" rx="12" fill="var(--ill-body-2)" />
      {/* Punched card feeding in */}
      <rect
        x="54"
        y="36"
        width="132"
        height="40"
        rx="6"
        fill="var(--ill-manila)"
        stroke="var(--ill-manila-edge)"
        strokeWidth="2"
      />
      <path d="M54 46 L64 36 L54 36 Z" fill="var(--ill-manila-edge)" />
      {/* Keyboard keys */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect
          key={`k${i}`}
          x={44 + i * 26}
          y={108}
          width={18}
          height={14}
          rx={3}
          fill="#ffffff"
          stroke="var(--ill-body-2)"
          strokeWidth="1.5"
        />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <rect
          key={`k2${i}`}
          x={56 + i * 26}
          y={130}
          width={18}
          height={14}
          rx={3}
          fill="#ffffff"
          stroke="var(--ill-body-2)"
          strokeWidth="1.5"
        />
      ))}
      {/* Accent status light */}
      <circle cx="200" cy="48" r="7" fill="var(--ill-accent)" />
    </svg>
  );
}
