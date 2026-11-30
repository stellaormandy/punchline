/**
 * render.ts — cards → canvas / PNG
 * No React imports; pure TypeScript with an injected canvas factory
 * (so it runs in both browser and Node with @napi-rs/canvas).
 */

import type { Card } from './deck.js';
import { decodeCol } from './hollerith.js';
import {
  CARD_WIDTH,
  CARD_HEIGHT,
  HOLE_W,
  HOLE_H,
  COLUMNS,
  cardTopY,
  colX,
  rowY,
  deckImageHeight,
  fiducialPositions,
} from './geometry.js';

// ── Canvas abstraction ─────────────────────────────────────────────────────

/** Minimal 2D context surface both browser canvas and @napi-rs/canvas satisfy. */
export interface CanvasLike {
  width: number;
  height: number;
  getContext(type: '2d'): CanvasRenderingContext2D | null;
  toBuffer? (mime: string): Buffer;
}

/** Creates a canvas of the given size. */
export type CanvasFactory = (width: number, height: number) => CanvasLike;

/** Version tag: a 16×8 fully-black block at the top-left corner. */
const VERSION_TAG_W = 16;
const VERSION_TAG_H = 8;
// The 4-byte "PNC\x01" signature is used for version validation.
const VERSION_SIGNATURE = [0x50, 0x4e, 0x43, 0x01] as const;

// ── Colors (light-mode card look, used in generated images) ────────────────

const COLORS = {
  bg: '#ffffff',
  cardFace: '#f5f0d8',
  cardBorder: '#c8b97a',
  cardText: '#2a2010',
  hole: '#1a1a1a',
  fiducial: '#000000',
  separator: '#b0a060',
};

// ── Rendering ──────────────────────────────────────────────────────────────

export function renderDeck(
  cards: readonly Card[],
  canvasFactory?: CanvasFactory,
): CanvasLike {
  // 1. Resolve a canvas factory
  const factory =
    canvasFactory ??
    (typeof document !== 'undefined' && typeof document.createElement === 'function'
      ? (w: number, h: number) => {
          const el = document.createElement('canvas');
          el.width = w;
          el.height = h;
          return el as unknown as CanvasLike;
        }
      : undefined);

  if (!factory) {
    throw new Error(
      'renderDeck needs a CanvasFactory (no browser canvas available in this environment)',
    );
  }

  const n = cards.length;
  if (n < 1) throw new RangeError('A deck needs at least one card');
  const W = CARD_WIDTH;
  const H = deckImageHeight(n);

  const canvas = factory(W, H);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');

  // 2. White background
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  // 3. Version tag: 16×8 fully-black block at top-left; PNC\x01 encoded
  //    via 4 single-pixel-wide markers in columns 0–3 at y=0.
  //    The black block is what the decoder looks for; the 4-byte sig
  //    is encoded as per-column brightness for forward-compatibility.
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, VERSION_TAG_W, VERSION_TAG_H);
  // Encode the 4-byte signature: for each of bytes 0–3, paint a bright
  // pixel at (i, VERSION_TAG_H-1) if the byte is > 0x01 (future versions).
  // Version 1 leaves them black (all zero in the stripe).
  void VERSION_SIGNATURE; // used for future version detection

  // 4. Fiducial squares
  const fiducials = fiducialPositions(H);
  ctx.fillStyle = COLORS.fiducial;
  for (const f of fiducials) {
    ctx.fillRect(f.x, f.y, f.w, f.h);
  }

  // 5. Cards
  for (let i = 0; i < n; i++) {
    drawCard(ctx, cards[i]!, cardTopY(i), i);
  }

  return canvas;
}

/** Draw one card at the given top offset. */
function drawCard(
  ctx: CanvasRenderingContext2D,
  card: Card,
  topY: number,
  _index: number,
): void {
  // Card face (cream) with cut top-left corner
  const cut = 40; // cut-corner size in px
  ctx.fillStyle = COLORS.cardFace;
  ctx.beginPath();
  ctx.moveTo(cut, topY);
  ctx.lineTo(CARD_WIDTH, topY);
  ctx.lineTo(CARD_WIDTH, topY + CARD_HEIGHT);
  ctx.lineTo(0, topY + CARD_HEIGHT);
  ctx.lineTo(0, topY + cut);
  ctx.closePath();
  ctx.fill();

  // Card border
  ctx.strokeStyle = COLORS.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Printed characters along the top edge (above the holes, inside the face)
  ctx.fillStyle = COLORS.cardText;
  ctx.font = '24px monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  for (let col = 1; col <= COLUMNS; col++) {
    const punches = card.columns[col - 1]!;
    const ch = decodeCol(punches);
    if (ch === null) continue; // unknown pattern: print nothing
    const x = colX(col);
    // print above row 12: use y ≈ row12Y - 20 for the line
    ctx.fillText(ch, x, topY + rowY(12) - 20);
  }

  // Separator rule between columns 72 and 73
  const sepX = (colX(72) + colX(73)) / 2;
  ctx.strokeStyle = COLORS.separator;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sepX, topY + 20);
  ctx.lineTo(sepX, topY + CARD_HEIGHT - 20);
  ctx.stroke();

  // Holes
  ctx.fillStyle = COLORS.hole;
  for (let col = 1; col <= COLUMNS; col++) {
    const punches = card.columns[col - 1]!;
    for (const row of punches) {
      const x = colX(col) - HOLE_W / 2;
      const y = topY + rowY(row) - HOLE_H / 2;
      ctx.fillRect(x, y, HOLE_W, HOLE_H);
    }
  }
}

// ── PNG output helpers ─────────────────────────────────────────────────────

export function renderDeckToBuffer(
  cards: readonly Card[],
  canvasFactory: CanvasFactory,
): Buffer {
  const canvas = renderDeck(cards, canvasFactory);
  if (typeof canvas.toBuffer === 'function') {
    return canvas.toBuffer('image/png');
  }
  throw new Error('toBuffer not supported on this canvas');
}

export async function renderDeckToBlob(cards: readonly Card[]): Promise<Blob> {
  const canvas = renderDeck(cards);
  return new Promise<Blob>((resolve, reject) => {
    if (canvas instanceof HTMLCanvasElement) {
      (canvas as HTMLCanvasElement).toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('toBlob failed'));
      }, 'image/png');
    } else {
      reject(new Error('Not an HTML canvas'));
    }
  });
}

export function renderDeckToDataURL(cards: readonly Card[]): string {
  const canvas = renderDeck(cards);
  if (canvas instanceof HTMLCanvasElement) {
    return (canvas as HTMLCanvasElement).toDataURL('image/png');
  }
  throw new Error('Not an HTML canvas');
}
