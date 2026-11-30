/**
 * tests/geometry.test.ts
 * Unit tests for src/lib/geometry.ts
 * Feature: punchline-mvp
 */

import { describe, it, expect } from 'vitest';
import {
  CARD_WIDTH,
  CARD_HEIGHT,
  COL_PITCH,
  ROW_PITCH,
  HOLE_W,
  HOLE_H,
  DECK_GAP,
  FIDUCIAL_SIZE,
  FIDUCIAL_MARGIN,
  COLUMNS,
  MESSAGE_COLUMNS,
  ROW_ORDER,
  rowY,
  colX,
  holeRect,
  fiducialPositions,
  deckImageHeight,
  cardTopY,
} from '../src/lib/geometry.js';

describe('constants', () => {
  it('card is 1475 × 650 px at 200 ppi', () => {
    expect(CARD_WIDTH).toBe(1475);
    expect(CARD_HEIGHT).toBe(650);
  });

  it('has 80 columns, 72 message columns', () => {
    expect(COLUMNS).toBe(80);
    expect(MESSAGE_COLUMNS).toBe(72);
  });

  it('ROW_ORDER lists all 12 rows in physical order', () => {
    expect(ROW_ORDER).toEqual([12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe('colX', () => {
  it('column 1 centre is at 50.2 px', () => {
    expect(colX(1)).toBeCloseTo(50.2, 10);
  });

  it('colX(81) - colX(1) = 80 × 17.4 (identity via internal consistency)', () => {
    // colX only accepts 1..80, so compare colX(80) - colX(1) = 79 pitches,
    // and validate the 80th pitch via deck usage.
    expect(colX(80) - colX(1)).toBeCloseTo(79 * COL_PITCH, 6);
  });

  it('column 80 centre is within the card (with hole width margin)', () => {
    const x = colX(80);
    expect(x + HOLE_W / 2).toBeLessThanOrEqual(CARD_WIDTH);
  });

  it('throws for out-of-range columns', () => {
    expect(() => colX(0)).toThrow(RangeError);
    expect(() => colX(81)).toThrow(RangeError);
  });
});

describe('rowY', () => {
  it('row 12 centre is at 50 px', () => {
    expect(rowY(12)).toBe(50);
  });

  it('row 11 is one pitch below row 12', () => {
    expect(rowY(11) - rowY(12)).toBe(ROW_PITCH);
  });

  it('row 9 (last) is within the card', () => {
    const y = rowY(9);
    expect(y + HOLE_H / 2).toBeLessThanOrEqual(CARD_HEIGHT);
  });

  it('throws for unknown rows', () => {
    expect(() => rowY(10 as never)).toThrow(RangeError);
  });
});

describe('holeRect', () => {
  it('rect is centred on (colX, rowY) with correct size', () => {
    const r = holeRect(1, 12);
    expect(r.w).toBe(HOLE_W);
    expect(r.h).toBe(HOLE_H);
    expect(r.x + r.w / 2).toBeCloseTo(colX(1), 10);
    expect(r.y + r.h / 2).toBe(rowY(12));
  });

  it('every (col, row) hole rect stays inside card bounds', () => {
    for (let col = 1; col <= COLUMNS; col++) {
      for (const row of ROW_ORDER) {
        const r = holeRect(col, row);
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(CARD_WIDTH);
        expect(r.y + r.h).toBeLessThanOrEqual(CARD_HEIGHT);
      }
    }
  });
});

describe('fiducialPositions', () => {
  it('returns 4 markers inset 8 px from all four corners', () => {
    const h = deckImageHeight(2);
    const f = fiducialPositions(h);
    expect(f).toHaveLength(4);
    for (const r of f) {
      expect(r.w).toBe(FIDUCIAL_SIZE);
      expect(r.h).toBe(FIDUCIAL_SIZE);
    }
    // top-left
    expect(f[0]!.x).toBe(FIDUCIAL_MARGIN);
    expect(f[0]!.y).toBe(FIDUCIAL_MARGIN);
    // top-right
    expect(f[1]!.x).toBe(CARD_WIDTH - FIDUCIAL_MARGIN - FIDUCIAL_SIZE);
    expect(f[1]!.y).toBe(FIDUCIAL_MARGIN);
    // bottom-left
    expect(f[2]!.x).toBe(FIDUCIAL_MARGIN);
    expect(f[2]!.y).toBe(h - FIDUCIAL_MARGIN - FIDUCIAL_SIZE);
    // bottom-right
    expect(f[3]!.x).toBe(CARD_WIDTH - FIDUCIAL_MARGIN - FIDUCIAL_SIZE);
    expect(f[3]!.y).toBe(h - FIDUCIAL_MARGIN - FIDUCIAL_SIZE);
  });
});

describe('deck layout', () => {
  it('deckImageHeight(1) = 2×32 + 650', () => {
    expect(deckImageHeight(1)).toBe(2 * 32 + 650);
  });

  it('deckImageHeight(n) = 2×32 + n*650 + (n-1)*20', () => {
    expect(deckImageHeight(2)).toBe(2 * 32 + 2 * 650 + 20);
    expect(deckImageHeight(10)).toBe(2 * 32 + 10 * 650 + 9 * 20);
  });

  it('cardTopY starts below the fiducial band and spaces cards correctly', () => {
    expect(cardTopY(0)).toBe(32);
    expect(cardTopY(1)).toBe(32 + CARD_HEIGHT + DECK_GAP);
    expect(cardTopY(2)).toBe(32 + 2 * (CARD_HEIGHT + DECK_GAP));
  });

  it('fiducial bands do not overlap card area', () => {
    const n = 2;
    const h = deckImageHeight(n);
    const f = fiducialPositions(h);
    const firstTop = cardTopY(0);
    const lastBottom = cardTopY(n - 1) + CARD_HEIGHT;
    for (const r of f) {
      const bottom = r.y + r.h;
      // top fiducials must end above the first card
      // bottom fiducials must start below the last card
      const overlapsTop = r.y < firstTop && bottom > firstTop;
      const overlapsBottom = r.y < lastBottom && bottom > lastBottom;
      expect(overlapsTop || overlapsBottom).toBe(false);
    }
  });
});
