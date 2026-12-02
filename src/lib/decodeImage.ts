/**
 * decodeImage.ts — PNG pixels → cards → message
 * No React imports; pure TypeScript.
 */

import {
  decodeCol,
  type ColumnPunches,
  type Row,
} from './hollerith.js';
import {
  CARD_WIDTH,
  CARD_HEIGHT,
  COL_PITCH,
  COL_FIRST_X,
  ROW_12_Y,
  ROW_PITCH,
  FIDUCIAL_SIZE,
  FIDUCIAL_MARGIN,
  DECK_GAP,
  COLUMNS,
  MESSAGE_COLUMNS,
  ROW_ORDER,
  cardTopY,
  deckImageHeight,
} from './geometry.js';
import { decodeDeck, type Card, type DecodeWarning } from './deck.js';

// ── Errors ────────────────────────────────────────────────────────────────

export class UnknownVersionError extends Error {
  constructor(public readonly tag: number[]) {
    super('Image version tag not recognised');
    this.name = 'UnknownVersionError';
  }
}

export class InvalidDeckError extends Error {
  constructor(reason = 'This does not look like a Punchline deck') {
    super(reason);
    this.name = 'InvalidDeckError';
  }
}

// ── Pixel helpers ──────────────────────────────────────────────────────────

export interface PixelView {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Sample the pixel at (x, y) as [r, g, b]. */
function samplePx(p: PixelView, x: number, y: number): [number, number, number] {
  const xi = Math.max(0, Math.min(p.width - 1, Math.round(x)));
  const yi = Math.max(0, Math.min(p.height - 1, Math.round(y)));
  const idx = (yi * p.width + xi) * 4;
  return [p.data[idx]!, p.data[idx + 1]!, p.data[idx + 2]!];
}

/** Average brightness of a small sample window (for robustness). */
function sampleBrightness(p: PixelView, x: number, y: number, r = 2): number {
  let sum = 0;
  let n = 0;
  for (let dx = -r; dx <= r; dx++) {
    for (let dy = -r; dy <= r; dy++) {
      const [rr, gg, bb] = samplePx(p, x + dx, y + dy);
      sum += (rr + gg + bb) / 3;
      n++;
    }
  }
  return sum / n;
}

// ── Version tag ────────────────────────────────────────────────────────────

const KNOWN_VERSIONS = [1];

function readVersionTag(p: PixelView): number {
  // The 16×8 solid-black block at the top-left corner identifies a
  // Punchline image. Scale the sample point to the image's dimensions.
  const scale = p.width / CARD_WIDTH;
  const cx = 8 * scale;
  const cy = 4 * scale;
  if (sampleBrightness(p, cx, cy, Math.max(1, Math.round(scale))) > 128) {
    const [r, g, b] = samplePx(p, Math.round(cx), Math.round(cy));
    throw new UnknownVersionError([r, g, b]);
  }
  return 1;
}

// ── Fiducial detection ─────────────────────────────────────────────────────

function detectFiducials(p: PixelView): number {
  // Scale factor from canonical deck coordinates to this image.
  const scale = p.width / CARD_WIDTH;
  const m = FIDUCIAL_MARGIN * scale;
  const s = FIDUCIAL_SIZE * scale;
  const corners = [
    { x: m + s / 2, y: m + s / 2 },
    { x: p.width - m - s / 2, y: m + s / 2 },
    { x: m + s / 2, y: p.height - m - s / 2 },
    { x: p.width - m - s / 2, y: p.height - m - s / 2 },
  ];
  let found = 0;
  for (const c of corners) {
    // Sample a small window around the expected centre to tolerate
    // rounding at small scales.
    if (sampleBrightness(p, c.x, c.y, Math.max(1, Math.round(s / 4))) < 100) found++;
  }
  return found;
}

// ── Affine transform ───────────────────────────────────────────────────────

/**
 * Compute a simple scale+translate mapping from canonical deck coordinates
 * to image coordinates, based on detected fiducials and the image size.
 * (Cards are never rotated in practice — only resized — so a similarity
 * transform with scale is sufficient.)
 */
function computeTransform(p: PixelView, nCards: number) {
  const canonicalW = CARD_WIDTH;
  const canonicalH = deckImageHeight(nCards);
  const scaleX = p.width / canonicalW;
  const scaleY = p.height / canonicalH;
  // Use a uniform scale (the aspect ratio is preserved by resizers);
  // but if not, the per-axis scale still maps corners correctly.
  return { scaleX, scaleY };
}

// ── Main decode pipeline ────────────────────────────────────────────────────

export interface DecodeResult {
  message: string;
  warnings: DecodeWarning[];
  /** Sender name from the deck's "FROM:" header card, if any. */
  from?: string;
}

export function decodePixels(p: PixelView): DecodeResult {
  // 1. Version tag
  const version = readVersionTag(p);
  if (!KNOWN_VERSIONS.includes(version)) {
    throw new UnknownVersionError([version]);
  }

  // 2. Fiducials
  const found = detectFiducials(p);
  if (found < 3) {
    throw new InvalidDeckError('This does not look like a Punchline deck');
  }

  // 3. Estimate card count from the image aspect ratio (width is the
  //    reliable anchor: deck images are always CARD_WIDTH wide pre-scale).
  //    H = 2*DECK_MARGIN + n*CARD_HEIGHT + (n-1)*DECK_GAP
  //      → n = (H - 2*DECK_MARGIN + DECK_GAP) / (CARD_HEIGHT + DECK_GAP)
  const canonicalH = (p.height / p.width) * CARD_WIDTH;
  const deckMargin = FIDUCIAL_MARGIN + FIDUCIAL_SIZE; // == DECK_MARGIN from geometry
  const est = (canonicalH - 2 * deckMargin + DECK_GAP) / (CARD_HEIGHT + DECK_GAP);
  let nCards = Math.round(est);
  if (nCards < 1) nCards = 1;
  // Up to 10 message cards plus an optional FROM header card.
  if (nCards > 11) nCards = 11;

  const { scaleX, scaleY } = computeTransform(p, nCards);

  // 4. Rebuild ColumnPunches for every card
  const cards: Card[] = [];
  for (let ci = 0; ci < nCards; ci++) {
    const columns: ColumnPunches[] = [];
    for (let col = 1; col <= COLUMNS; col++) {
      const imgX = (COL_FIRST_X + (col - 1) * COL_PITCH) * scaleX;
      const rows = new Set<Row>();
      for (let ri = 0; ri < ROW_ORDER.length; ri++) {
        const canonicalY = cardTopY(ci) + ROW_12_Y + ri * ROW_PITCH;
        const imgY = canonicalY * scaleY;
        const bright = sampleBrightness(p, imgX, imgY, 1);
        if (bright < 128) {
          rows.add(ROW_ORDER[ri] as Row);
        }
      }
      columns.push(rows);
    }
    cards.push({ columns, seqNum: '' });
  }

  // 5. Read sequence numbers, order, decode
  const { cards: ordered, warnings: orderWarnings } = orderCards(cards);
  const { message, warnings: decodeWarnings, from } = decodeDeck(ordered);

  const warnings = [...orderWarnings, ...decodeWarnings];
  return from ? { message, warnings, from } : { message, warnings };
}

// ── Card ordering ──────────────────────────────────────────────────────────

/** Read a card's sequence number from its decoded columns. */
function readSeqFromCols(card: Card): number | null {
  let seq = '';
  for (let c = MESSAGE_COLUMNS; c < COLUMNS; c++) {
    const ch = decodeCol(card.columns[c]!);
    if (ch === null) return null;
    seq += ch;
  }
  if (!seq.startsWith('PNCH')) return null;
  const num = parseInt(seq.slice(4), 10);
  return Number.isNaN(num) ? null : num;
}

function orderCards(
  cards: Card[],
): { cards: Card[]; warnings: DecodeWarning[] } {
  const warnings: DecodeWarning[] = [];

  // Attach detected seq numbers
  const withSeq = cards
    .map((card, idx) => ({ card, idx, seq: readSeqFromCols(card) }))
    .filter((e) => e.seq !== null) as { card: Card; idx: number; seq: number }[];

  if (withSeq.length === 0) {
    // No seq info; keep order, warn
    warnings.push({ type: 'unreadable-col', cardIndex: 0, col: 73 });
    return { cards, warnings };
  }

  // Sort by seq
  const sorted = [...withSeq].sort((a, b) => a.seq - b.seq);
  const ordered = sorted.map((e) => e.card);

  // Gaps → missing-card warning
  const seqs = sorted.map((e) => e.seq);
  for (let i = 1; i < seqs.length; i++) {
    if (seqs[i]! > seqs[i - 1]! + 1) {
      warnings.push({ type: 'missing-card', cardIndex: seqs[i - 1]! });
    }
  }

  // Out-of-order input (original order differs from sorted order)
  const origIdx = sorted.map((e) => e.idx);
  for (let i = 1; i < origIdx.length; i++) {
    if (origIdx[i]! < origIdx[i - 1]!) {
      warnings.push({ type: 'out-of-order', cardIndex: origIdx[i]! });
      break;
    }
  }

  // Cards without a readable seq were dropped from the ordered list;
  // append them at the end so their content is not lost.
  const withoutSeqIdx = new Set(
    cards.map((_c, i) => i).filter((i) => readSeqFromCols(cards[i]!) === null),
  );
  if (withoutSeqIdx.size > 0) {
    for (const i of withoutSeqIdx) {
      ordered.push(cards[i]!);
    }
  }

  return { cards: ordered, warnings };
}

// ── Browser entry ─────────────────────────────────────────────────────────

export async function decodeImageFile(blob: Blob): Promise<DecodeResult> {
  // Decode PNG/JPEG blob to pixels
  let pixels: PixelView;
  try {
    pixels = await blobToPixelsViaImageBitmap(blob);
  } catch {
    pixels = await blobToPixelsViaImage(blob);
  }

  try {
    return decodePixels(pixels);
  } catch (err) {
    if (err instanceof UnknownVersionError) {
      // Distinguish: unrecognized tag could be "newer version"
      throw new Error(
        'This image was made by a newer version of Punchline. Try updating.',
      );
    }
    throw err;
  }
}

async function blobToPixelsViaImageBitmap(blob: Blob): Promise<PixelView> {
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  ctx.drawImage(bmp, 0, 0);
  const data = ctx.getImageData(0, 0, bmp.width, bmp.height);
  return { data: data.data, width: bmp.width, height: bmp.height };
}

async function blobToPixelsViaImage(blob: Blob): Promise<PixelView> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.naturalWidth, img.naturalHeight);
    return { data: data.data, width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}
