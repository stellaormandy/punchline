/**
 * PrinterSvg.tsx — flat, minimal illustration of a line printer.
 *
 * Placeholder station illustration for the Room overview. Purely decorative
 * (`aria-hidden`); the accessible name is provided by the surrounding
 * StationFrame. No company names, logos, or trademarks (Requirement 2.6).
 */

import './illustration.css';

export function PrinterSvg() {
  return (
    <svg
      className="station-illustration"
      viewBox="0 0 240 180"
      role="presentation"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Printer body */}
      <rect x="30" y="80" width="180" height="76" rx="14" fill="var(--ill-body)" />
      <rect x="30" y="80" width="180" height="20" rx="10" fill="var(--ill-body-2)" />
      {/* Paper strip emerging from the top */}
      <rect
        x="70"
        y="20"
        width="100"
        height="72"
        rx="4"
        fill="#ffffff"
        stroke="var(--ill-body-2)"
        strokeWidth="2"
      />
      {/* Printed lines */}
      {[0, 1, 2].map((i) => (
        <rect
          key={`line${i}`}
          x={82}
          y={34 + i * 14}
          width={i === 2 ? 48 : 76}
          height={5}
          rx={2.5}
          fill="var(--ill-dark)"
        />
      ))}
      {/* Accent feed roller */}
      <circle cx="196" cy="128" r="7" fill="var(--ill-accent)" />
    </svg>
  );
}
