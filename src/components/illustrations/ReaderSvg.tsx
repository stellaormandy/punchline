/**
 * ReaderSvg.tsx — flat, minimal illustration of a card-reader machine.
 *
 * Placeholder station illustration for the Room overview. Purely decorative
 * (`aria-hidden`); the accessible name is provided by the surrounding
 * StationFrame. No company names, logos, or trademarks (Requirement 2.6).
 */

import './illustration.css';

export function ReaderSvg() {
  return (
    <svg
      className="station-illustration"
      viewBox="0 0 240 180"
      role="presentation"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Cabinet */}
      <rect x="24" y="40" width="192" height="120" rx="16" fill="var(--ill-body)" />
      {/* Intake slot */}
      <rect x="44" y="58" width="152" height="18" rx="9" fill="var(--ill-dark)" />
      {/* Card entering the slot */}
      <rect
        x="70"
        y="30"
        width="100"
        height="34"
        rx="5"
        fill="var(--ill-manila)"
        stroke="var(--ill-manila-edge)"
        strokeWidth="2"
      />
      {/* Window showing a scan line */}
      <rect x="54" y="92" width="132" height="48" rx="8" fill="#ffffff" stroke="var(--ill-body-2)" strokeWidth="2" />
      <rect x="54" y="112" width="132" height="4" rx="2" fill="var(--ill-accent)" />
    </svg>
  );
}
