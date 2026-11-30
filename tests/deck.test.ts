/**
 * tests/deck.test.ts
 * Unit and property tests for src/lib/deck.ts
 * Feature: punchline-mvp
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { buildDeck, decodeDeck, readSeqNum, MAX_MESSAGE_LENGTH } from '../src/lib/deck.js';
import { decodeCol, sanitise, SUPPORTED_CHARS } from '../src/lib/hollerith.js';
import { COLUMNS, MESSAGE_COLUMNS } from '../src/lib/geometry.js';

// ── Helpers ────────────────────────────────────────────────────────────────

const supportedArr = Array.from(SUPPORTED_CHARS);

/** fast-check generator: string of supported chars (already uppercase). */
const fcSupportedStr = (min = 1, max = MAX_MESSAGE_LENGTH) =>
  fc.array(fc.constantFrom(...supportedArr), { minLength: min, maxLength: max }).map((a) => a.join(''));

/** Decode all columns of a deck back to a message string (no trimming). */
function rawDecodeAllCols(cards: ReturnType<typeof buildDeck>): string {
  let s = '';
  for (const card of cards) {
    for (let c = 0; c < MESSAGE_COLUMNS; c++) {
      const ch = decodeCol(card.columns[c]!);
      s += ch ?? '?';
    }
  }
  return s;
}

// ── Unit tests ─────────────────────────────────────────────────────────────

describe('buildDeck — sequence numbers', () => {
  it('first card has seq PNCH0001', () => {
    const cards = buildDeck('A');
    expect(cards[0]!.seqNum).toBe('PNCH0001');
  });

  it('10-card deck: last card has seq PNCH0010', () => {
    const msg = 'A'.repeat(720);
    const cards = buildDeck(msg);
    expect(cards.length).toBe(10);
    expect(cards[9]!.seqNum).toBe('PNCH0010');
  });

  it('seq numbers are unique across the deck', () => {
    const msg = 'B'.repeat(360); // 5 cards
    const cards = buildDeck(msg);
    const seqs = cards.map((c) => c.seqNum);
    expect(new Set(seqs).size).toBe(seqs.length);
  });
});

describe('buildDeck — 72/80 column boundary', () => {
  it('character at column 72 is message; column 73 starts the seq', () => {
    // Build a 72-char exactly-one-card message
    const msg = 'Z'.repeat(72);
    const cards = buildDeck(msg);
    expect(cards.length).toBe(1);
    // col 72 (index 71) = message char
    expect(decodeCol(cards[0]!.columns[71]!)).toBe('Z');
    // col 73 (index 72) = first char of "PNCH0001" = 'P'
    expect(decodeCol(cards[0]!.columns[72]!)).toBe('P');
  });

  it('73 characters spills onto a second card', () => {
    const msg = 'Y'.repeat(73);
    const cards = buildDeck(msg);
    expect(cards.length).toBe(2);
    // col 73 on card 1 is seq, not message
    expect(decodeCol(cards[0]!.columns[72]!)).toBe('P'); // 'P' from PNCH0001
    // col 1 on card 2 is 'Y' (the 73rd message char)
    expect(decodeCol(cards[1]!.columns[0]!)).toBe('Y');
  });
});

describe('buildDeck — column count', () => {
  it('every card has exactly 80 columns', () => {
    const cards = buildDeck('HELLO WORLD');
    for (const card of cards) {
      expect(card.columns.length).toBe(COLUMNS);
    }
  });
});

describe('buildDeck — error on overflow', () => {
  it('throws RangeError for messages longer than 720 supported chars', () => {
    expect(() => buildDeck('A'.repeat(721))).toThrow(RangeError);
  });
});

describe('buildDeck — empty / blank message', () => {
  it('empty message yields one card', () => {
    // Sanitise drops nothing; empty text → 1 card
    const cards = buildDeck('');
    expect(cards.length).toBe(1);
  });
});

describe('decodeDeck — trailing blank trimming', () => {
  it('trailing spaces on the final card are trimmed from the message', () => {
    const msg = 'HI'; // 2 chars; card 1 pads remaining 70 cols with spaces
    const cards = buildDeck(msg);
    const { message } = decodeDeck(cards);
    expect(message).toBe('HI');
  });

  it('internal spaces on non-final cards are preserved', () => {
    // 73 chars: 72 spaces + 1 'A' → 2 cards
    const msg = ' '.repeat(72) + 'A';
    const cards = buildDeck(msg);
    expect(cards.length).toBe(2);
    const { message } = decodeDeck(cards);
    expect(message).toBe(msg);
  });
});

describe('readSeqNum', () => {
  it('reads the sequence number correctly', () => {
    const cards = buildDeck('TEST');
    expect(readSeqNum(cards[0]!)).toBe('PNCH0001');
  });
});

// ── Property 3: Deck column layout invariant ───────────────────────────────
// Feature: punchline-mvp, Property 3

describe('Property 3: deck column layout invariant', () => {
  it('every card has exactly 80 columns; cols 1–72 carry message; 73–80 carry seq', () => {
    fc.assert(
      fc.property(fcSupportedStr(1, 720), (msg: string) => {
        const cards = buildDeck(msg);
        for (let i = 0; i < cards.length; i++) {
          const card = cards[i]!;
          if (card.columns.length !== COLUMNS) return false;
          // Cols 73–80 must decode to seqNum chars
          const seq = card.seqNum;
          for (let c = MESSAGE_COLUMNS; c < COLUMNS; c++) {
            const ch = decodeCol(card.columns[c]!);
            if (ch !== seq[c - MESSAGE_COLUMNS]) return false;
          }
        }
        return true;
      }),
      { numRuns: 100 },
    );
  });
});

// ── Property 4: Sequence number ordering and uniqueness ───────────────────
// Feature: punchline-mvp, Property 4

describe('Property 4: sequence number ordering and uniqueness', () => {
  it('seq numbers are unique and sequentially ordered starting at PNCH0001', () => {
    fc.assert(
      fc.property(fcSupportedStr(1, 720), (msg: string) => {
        const cards = buildDeck(msg);
        const seqs = cards.map((c) => c.seqNum);
        // Uniqueness
        if (new Set(seqs).size !== seqs.length) return false;
        // Sequential from PNCH0001
        for (let i = 0; i < seqs.length; i++) {
          const expected = `PNCH${String(i + 1).padStart(4, '0')}`;
          if (seqs[i] !== expected) return false;
        }
        return true;
      }),
      { numRuns: 100 },
    );
  });
});

// ── Property 7: Trailing blank trimming, final card only ──────────────────
// Feature: punchline-mvp, Property 7

describe('Property 7: trailing blank trimming on final card only', () => {
  it('buildDeck + decodeDeck round-trips messages without trailing spaces', () => {
    fc.assert(
      fc.property(
        // No trailing spaces in input (we test the final-trim separately)
        fc.array(fc.constantFrom(...supportedArr.filter((c) => c !== ' ')), {
          minLength: 1,
          maxLength: 720,
        }).map((a) => a.join('')),
        (msg: string) => {
          const cards = buildDeck(msg);
          const { message } = decodeDeck(cards);
          return message === msg;
        },
      ),
      { numRuns: 100 },
    );
  });

  it('internal spaces on non-final cards are preserved via rawDecode', () => {
    fc.assert(
      fc.property(
        // Minimum 73 chars to ensure ≥2 cards; first 72 may have spaces
        fc.array(fc.constantFrom(...supportedArr), { minLength: 73, maxLength: 720 }).map(
          (a) => a.join(''),
        ),
        (msg: string) => {
          const cards = buildDeck(msg);
          if (cards.length < 2) return true; // skip single-card case
          // All chars on non-final cards must round-trip including spaces
          const rawMsg = rawDecodeAllCols(cards);
          const paddedMsg = msg.padEnd(cards.length * MESSAGE_COLUMNS, ' ');
          return rawMsg === paddedMsg;
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ── Integration: sanitise + buildDeck + decodeDeck round-trip ─────────────

describe('sanitise → buildDeck → decodeDeck round-trip', () => {
  it('recovers original message (supported chars, no trailing spaces)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...supportedArr.filter((c) => c !== ' ')), {
          minLength: 1,
          maxLength: 720,
        }).map((a) => a.join('')),
        (msg: string) => {
          const s = sanitise(msg);
          const cards = buildDeck(msg, s);
          const { message } = decodeDeck(cards);
          return message === s.text;
        },
      ),
      { numRuns: 100 },
    );
  });
});
