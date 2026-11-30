/**
 * geometry.ts — card dimensions, hole positions, fiducial positions
 *
 * All values in pixels at 200 ppi, matching real 80-column punch card
 * proportions (7 3/8" × 3 1/4").
 * No React imports; pure TypeScript.
 */

// ── Constants (200 ppi) ────────────────────────────────────────────────────

/** Card width: 7.375 in × 200 ppi = 1475. */
export const CARD_WIDTH = 1475;

/** Card height: 3.25 in × 200 ppi = 650. */
export const CARD_HEIGHT = 650;

/** Horizontal pitch between column centres: 0.087 in → 17.4 px. */
export const COL_PITCH = 17.4;

/** Centre of column 1, in px from the card's left edge: 0.251 in → 50.2. */
export const COL_FIRST_X = 50.2;

/** Vertical pitch between row centres: 0.25 in → 50 px. */
export const ROW_PITCH = 50;

/** Centre of row 12, in px from the card's top edge: 0.25 in → 50. */
export const ROW_12_Y = 50;

/** Punched hole width: 0.055 in → 11 px. */
export const HOLE_W = 11;

/** Punched hole height: 0.125 in → 25 px. */
export const HOLE_H = 25;

/** Vertical gap between cards in a deck image. */
export const DECK_GAP = 20;

/** Fiducial marker side length. */
export const FIDUCIAL_SIZE = 24;

/** Fiducial inset from deck-image edge. */
export const FIDUCIAL_MARGIN = 8;

/** Total columns per card. */
export const COLUMNS = 80;

/** Message columns (1–72); 73–80 hold the sequence number. */
export const MESSAGE_COLUMNS = 72;

// ── Row / column indexing ──────────────────────────────────────────────────

/**
 * The 12 rows, top to bottom, as they appear on a real card.
 * Index 0 is row 12, index 11 is row 9.
 */
export const ROW_ORDER: readonly number[] = [12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Y coordinate (px from card top) of a row's hole centre. */
export function rowY(row: number): number {
  const idx = ROW_ORDER.indexOf(row);
  if (idx < 0) throw new RangeError(`Unknown row: ${row}`);
  return ROW_12_Y + idx * ROW_PITCH;
}

/** X coordinate (px from card left) of a 1-indexed column's centre. */
export function colX(col: number): number {
  if (col < 1 || col > COLUMNS) throw new RangeError(`Column out of range 1..80: ${col}`);
  return COL_FIRST_X + (col - 1) * COL_PITCH;
}

/**
 * Vertical margin band above and below the card stack, sized so the
 * fiducial markers (inset FIDUCIAL_MARGIN, side FIDUCIAL_SIZE) sit
 * fully outside the card area.
 */
export const DECK_MARGIN = FIDUCIAL_MARGIN + FIDUCIAL_SIZE;

/** Y offset of a card's top edge inside a deck image (0-indexed card). */
export function cardTopY(cardIndex: number): number {
  return DECK_MARGIN + cardIndex * (CARD_HEIGHT + DECK_GAP);
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Rectangle of the hole at (col, row), in card-local coordinates.
 * (col is 1-indexed, row is a Row value.)
 */
export function holeRect(col: number, row: number): Rect {
  const cx = colX(col);
  const cy = rowY(row);
  return { x: cx - HOLE_W / 2, y: cy - HOLE_H / 2, w: HOLE_W, h: HOLE_H };
}

/**
 * Rectangles of the four fiducial markers for a deck image of the given
 * total height. Fiducials sit at FIDUCIAL_MARGIN inset from all four
 * deck-image corners.
 */
export function fiducialPositions(deckHeight: number): readonly Rect[] {
  const m = FIDUCIAL_MARGIN;
  const s = FIDUCIAL_SIZE;
  return [
    // top-left
    { x: m, y: m, w: s, h: s },
    // top-right
    { x: CARD_WIDTH - m - s, y: m, w: s, h: s },
    // bottom-left
    { x: m, y: deckHeight - m - s, w: s, h: s },
    // bottom-right
    { x: CARD_WIDTH - m - s, y: deckHeight - m - s, w: s, h: s },
  ];
}

/** Total deck image height for n cards. */
export function deckImageHeight(nCards: number): number {
  if (nCards < 1) throw new RangeError('A deck needs at least one card');
  // Top margin + cards + gaps + bottom margin
  return 2 * DECK_MARGIN + nCards * CARD_HEIGHT + (nCards - 1) * DECK_GAP;
}
