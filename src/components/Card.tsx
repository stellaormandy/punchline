/**
 * Card.tsx — an 80-column punch card rendered as accessible DOM.
 *
 * The card face, printed top-edge characters, cut corner, and holes are
 * all positioned from geometry.ts values so the DOM card and the PNG
 * deck stay visually identical.
 */

import { useMemo } from 'react';
import type { Card as CardModel } from '../lib/deck.js';
import { decodeCol, explainCol } from '../lib/hollerith.js';
import {
  CARD_WIDTH,
  CARD_HEIGHT,
  COLUMNS,
  HOLE_W,
  HOLE_H,
  colX,
  rowY,
  ROW_ORDER,
} from '../lib/geometry.js';

export interface CardProps {
  card: CardModel;
  /** Display scale (1 = 1475 × 650 px). Default 0.55. */
  scale?: number;
  /** Called with the column number when a punched hole is tapped. */
  onHoleClick?: (col: number, row: number) => void;
  /** Number of punched holes revealed (keypunch animation). Default: all. */
  revealed?: number;
  /** Extra class for the root element. */
  className?: string;
}

interface PunchedHole {
  col: number;
  row: number;
  ch: string;
  explanation: string;
}

export function Card({
  card,
  scale = 0.55,
  onHoleClick,
  revealed = Infinity,
  className,
}: CardProps) {
  const w = CARD_WIDTH * scale;
  const h = CARD_HEIGHT * scale;

  // Collect punched holes in punch order (column-major, like a keypunch).
  const holes = useMemo<PunchedHole[]>(() => {
    const list: PunchedHole[] = [];
    for (let col = 1; col <= COLUMNS; col++) {
      const punches = card.columns[col - 1]!;
      if (punches.size === 0) continue;
      const ch = decodeCol(punches) ?? '?';
      const explanation = explainCol(punches) ?? 'Unrecognised punch pattern';
      for (const row of punches) {
        list.push({ col, row, ch, explanation });
      }
    }
    return list;
  }, [card]);

  // Printed characters along the top edge.
  const printed = useMemo(() => {
    const chars: { col: number; ch: string }[] = [];
    for (let col = 1; col <= COLUMNS; col++) {
      const ch = decodeCol(card.columns[col - 1]!);
      if (ch === null) continue;
      chars.push({ col, ch });
    }
    return chars;
  }, [card]);

  const cut = 40 * scale;
  const fontSize = Math.max(9, 24 * scale);

  // Printed glyph height in card-space (unscaled), matching the 24 px base
  // used for fontSize. Used to lift printed text fully above Row 12's holes.
  const printedTextHeight = 24;
  // Baseline of the printed row, in card-space px from the top edge: placed so
  // the glyphs sit entirely above the top edge of the Row-12 hole rectangle.
  const printedTop = rowY(12) - HOLE_H / 2 - printedTextHeight;

  return (
    <div
      className={`punch-card ${className ?? ''}`}
      style={{
        width: `${w}px`,
        height: `${h}px`,
        clipPath: `polygon(${cut}px 0, 100% 0, 100% 100%, 0 100%, 0 ${cut}px)`,
      }}
      role="img"
      aria-label={`Punch card ${card.seqNum}: 80 columns, ${holes.length} punched holes`}
    >
      <div className="punch-card__rowlabels" aria-hidden="true">
        {ROW_ORDER.map((row) => (
          <span
            key={row}
            className="punch-card__rowlabel"
            style={{ top: `${rowY(row) * scale - fontSize * 0.75}px` }}
          >
            {row}
          </span>
        ))}
      </div>

      {printed.map(({ col, ch }) => (
        <span
          key={`p${col}`}
          className="punch-card__printed"
          style={{
            left: `${colX(col) * scale}px`,
            top: `${printedTop * scale}px`,
            fontSize: `${fontSize}px`,
          }}
          aria-hidden="true"
        >
          {ch}
        </span>
      ))}

      {holes.map((hole, i) => {
        const visible = i < revealed;
        return (
          <button
            key={`${hole.col}-${hole.row}`}
            type="button"
            className={`punch-card__hole ${visible ? 'is-punched' : ''}`}
            style={{
              left: `${(colX(hole.col) - HOLE_W / 2) * scale}px`,
              top: `${(rowY(hole.row) - HOLE_H / 2) * scale}px`,
              width: `${HOLE_W * scale}px`,
              height: `${HOLE_H * scale}px`,
              // Stagger the keypunch reveal per hole.
              animationDelay: `${i * 14}ms`,
            }}
            onClick={() => onHoleClick?.(hole.col, hole.row)}
            aria-label={`Column ${hole.col}, ${hole.explanation}`}
            tabIndex={visible ? 0 : -1}
          />
        );
      })}
    </div>
  );
}
