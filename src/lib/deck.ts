/**
 * deck.ts — message → cards (72-char text + sequence columns 73–80)
 * No React imports; pure TypeScript.
 */

import {
  encodeChar,
  sanitise,
  type ColumnPunches,
  type SanitiseResult,
} from './hollerith.js';
import { COLUMNS, MESSAGE_COLUMNS } from './geometry.js';

// ── Types ──────────────────────────────────────────────────────────────────

/** A single 80-column punch card. */
export interface Card {
  /** Exactly 80 column entries; index 0 = column 1. */
  columns: ColumnPunches[];
  /** The 8-character sequence number, e.g. "PNCH0001". */
  seqNum: string;
}

export interface DeckBuildResult {
  cards: Card[];
  /** Output of sanitise() for UI notices. */
  sanitised: SanitiseResult;
}

/** Max characters a deck can hold: 10 cards × 72 columns. */
export const MAX_MESSAGE_LENGTH = 720;

/** Optional sender name, punched on a "FROM:" header card at the front. */
export const MAX_FROM_LENGTH = 24;
export const FROM_PREFIX = 'FROM: ';

/** Sanitise a sender name for the header card ('' when none). */
export function sanitiseFrom(from: string | undefined): string {
  if (!from) return '';
  return sanitise(from).text.trim().slice(0, MAX_FROM_LENGTH).trim();
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Pad a 1-indexed sequence number to 4 digits: 1 → "0001".
 */
function padSeq(n: number): string {
  return String(n).padStart(4, '0');
}

// ── Deck building ──────────────────────────────────────────────────────────

/**
 * Build a deck of cards from a raw message string.
 *
 * - Sanitises the input (uppercase, supported chars only).
 * - Chunks the text into 72-char pieces (columns 1–72).
 * - Encodes "PNCH" + 4-digit sequence number into columns 73–80.
 * - Throws RangeError if the sanitised message exceeds 720 characters.
 *
 * Accepts a pre-sanitised text via `alreadySanitised` to avoid re-sanitising.
 */
export function buildDeck(
  message: string,
  alreadySanitised?: SanitiseResult,
  from?: string,
): Card[] {
  const s = alreadySanitised ?? sanitise(message);
  const text = s.text;
  const sender = sanitiseFrom(from);

  if (text.length > MAX_MESSAGE_LENGTH) {
    throw new RangeError(
      `Message too long: ${text.length} characters (max ${MAX_MESSAGE_LENGTH}).`,
    );
  }

  // Number of cards: at least 1 (so an empty message still yields a blank card
  // the user can see and share).
  const nCards = Math.max(1, Math.ceil(text.length / MESSAGE_COLUMNS));

  const cards: Card[] = [];

  // Optional header card (sequence 0000): "FROM: NAME". Real decks often began
  // with a header or job card saying whose deck it was.
  if (sender) {
    const header = (FROM_PREFIX + sender).slice(0, MESSAGE_COLUMNS);
    const columns: ColumnPunches[] = new Array(COLUMNS);
    for (let c = 0; c < MESSAGE_COLUMNS; c++) columns[c] = encodeChar(header[c] ?? ' ');
    const seqNum = `PNCH${padSeq(0)}`;
    for (let c = 0; c < 8; c++) columns[MESSAGE_COLUMNS + c] = encodeChar(seqNum[c]!);
    cards.push({ columns, seqNum });
  }

  for (let i = 0; i < nCards; i++) {
    const chunk = text.slice(i * MESSAGE_COLUMNS, (i + 1) * MESSAGE_COLUMNS);

    // Columns 1–72: message (blank-padded)
    const columns: ColumnPunches[] = new Array(COLUMNS);
    for (let c = 0; c < MESSAGE_COLUMNS; c++) {
      const ch = chunk[c] ?? ' ';
      columns[c] = encodeChar(ch);
    }

    // Columns 73–80: sequence number "PNCH" + zero-padded index
    const seqNum = `PNCH${padSeq(i + 1)}`;
    for (let c = 0; c < 8; c++) {
      columns[MESSAGE_COLUMNS + c] = encodeChar(seqNum[c]!);
    }

    cards.push({ columns, seqNum });
  }

  return cards;
}

// ── Deck decoding (cards → message) ─────────────────────────────────────────

/**
 * Decode an ordered array of cards back to its message.
 *
 * - Reads columns 1–72 via the decode table.
 * - Columns with unrecognised punch patterns become '?'; they are reported
 *   so the UI can mark them visibly.
 * - Trims trailing blanks on the final card only (requirement 4.8).
 *
 * Returns the message plus per-card column-level info for UI marking.
 */
export interface DecodeWarning {
  type: 'unreadable-col' | 'missing-card' | 'out-of-order';
  cardIndex: number;
  col?: number;
}

export interface DeckDecodeResult {
  message: string;
  warnings: DecodeWarning[];
  /** Sender name from a "FROM:" header card, when the deck has one. */
  from?: string;
}

export function decodeDeck(cards: readonly Card[]): DeckDecodeResult {
  const warnings: DecodeWarning[] = [];
  const parts: string[] = [];

  for (let i = 0; i < cards.length; i++) {
    const card = cards[i]!;
    let cardText = '';
    for (let c = 0; c < MESSAGE_COLUMNS; c++) {
      const punches = card.columns[c] ?? new Set();
      let ch = hollerithDecode(punches);
      if (ch === null) {
        warnings.push({ type: 'unreadable-col', cardIndex: i, col: c + 1 });
        ch = '?';
      }
      cardText += ch;
    }
    parts.push(cardText);
  }

  // A leading "FROM: NAME" header card names the sender; it isn't part of the message.
  let from: string | undefined;
  if (parts.length > 1 && parts[0]!.startsWith(FROM_PREFIX.trim())) {
    from = parts[0]!.slice(FROM_PREFIX.trim().length).trim() || undefined;
    parts.shift();
  }

  let message = parts.join('');
  if (parts.length > 0) {
    // Trim trailing blanks on the final card only
    const last = parts[parts.length - 1]!;
    const trimmed = last.replace(/ +$/, '');
    message = parts.slice(0, -1).join('') + trimmed;
  }

  return from ? { message, warnings, from } : { message, warnings };
}

// Import placed at the bottom for the above helper to keep encode/decode
// symmetric; hoisting makes this safe.
import { decodeCol as hollerithDecode } from './hollerith.js';

/**
 * Read the sequence number of a card from its punches (columns 73–80).
 * Returns null if any sequence column fails to decode.
 */
export function readSeqNum(card: Card): string | null {
  let seq = '';
  for (let c = MESSAGE_COLUMNS; c < COLUMNS; c++) {
    const ch = hollerithDecode(card.columns[c] ?? new Set());
    if (ch === null) return null;
    seq += ch;
  }
  return seq;
}

/**
 * Reorder cards by their sequence numbers and report deck-level warnings.
 * Cards without a readable seq number keep their input order.
 */
export function orderCardsBySeq(
  cards: readonly Card[],
): { cards: Card[]; warnings: DecodeWarning[] } {
  const warnings: DecodeWarning[] = [];

  const indexed = cards.map((card, idx) => ({ card, idx }));
  const withSeq = indexed.filter((e) => readSeqNum(e.card) !== null);
  if (withSeq.length < cards.length) {
    // Some cards had unreadable sequence numbers; warn per card
    for (const e of indexed) {
      if (readSeqNum(e.card) === null) {
        warnings.push({ type: 'unreadable-col', cardIndex: e.idx, col: 73 });
      }
    }
  }

  // Parse seq numbers like PNCH0001
  const parsed = withSeq
    .map((e) => {
      const seq = readSeqNum(e.card)!;
      const num = parseInt(seq.slice(4), 10);
      return { ...e, seq, num: Number.isNaN(num) ? null : num };
    })
    .filter((e) => e.num !== null);

  if (parsed.length === 0) return { cards: [...cards], warnings };

  parsed.sort((a, b) => (a.num! - b.num!));

  // Detect missing cards (gaps) and out-of-order input
  const nums = parsed.map((p) => p.num as number);
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  if (max - min + 1 !== nums.length) {
    warnings.push({ type: 'missing-card', cardIndex: min });
  }

  const orderedIdx = parsed.map((p) => p.idx);
  for (let i = 1; i < orderedIdx.length; i++) {
    if (orderedIdx[i]! < orderedIdx[i - 1]!) {
      warnings.push({ type: 'out-of-order', cardIndex: orderedIdx[i]! });
      break; // one warning suffices for the deck
    }
  }

  const ordered = parsed.map((p) => p.card);
  return { cards: ordered, warnings };
}
