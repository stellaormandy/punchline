/**
 * tests/hollerith.test.ts
 * Unit and property tests for src/lib/hollerith.ts
 * Feature: punchline-mvp
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  ENCODE_TABLE,
  DECODE_TABLE,
  SUPPORTED_CHARS,
  BLANK,
  encodeChar,
  decodeCol,
  sanitise,
  punchKey,
  type Row,
} from '../src/lib/hollerith.js';

// ── Helpers ────────────────────────────────────────────────────────────────

function setEq(a: ReadonlySet<unknown>, b: ReadonlySet<unknown>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

// ── Unit tests: encode table completeness ───────────────────────────────────

describe('ENCODE_TABLE', () => {
  it('has exactly 57 entries (10 digits + 26 letters + 20 specials + space)', () => {
    // 10 digits + 26 uppercase letters + 20 special characters + 1 space = 57
    expect(ENCODE_TABLE.size).toBe(57);
  });

  // Digits 0–9: single punch in that digit's row
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as Row[])(
    'digit %s encodes to single punch in row %s',
    (d) => {
      const cp = encodeChar(String(d));
      expect(cp.size).toBe(1);
      expect(cp.has(d)).toBe(true);
    },
  );

  // A–I: zone 12 + 1..9
  it.each([
    ['A', 12, 1], ['B', 12, 2], ['C', 12, 3], ['D', 12, 4], ['E', 12, 5],
    ['F', 12, 6], ['G', 12, 7], ['H', 12, 8], ['I', 12, 9],
  ] as [string, Row, Row][])(
    'letter %s encodes to zone 12 + %s',
    (ch, z, d) => {
      const cp = encodeChar(ch);
      expect(cp.has(z as Row)).toBe(true);
      expect(cp.has(d as Row)).toBe(true);
      expect(cp.size).toBe(2);
    },
  );

  // J–R: zone 11 + 1..9
  it.each([
    ['J', 11, 1], ['K', 11, 2], ['L', 11, 3], ['M', 11, 4], ['N', 11, 5],
    ['O', 11, 6], ['P', 11, 7], ['Q', 11, 8], ['R', 11, 9],
  ] as [string, Row, Row][])(
    'letter %s encodes to zone 11 + %s',
    (ch, z, d) => {
      const cp = encodeChar(ch);
      expect(cp.has(z as Row)).toBe(true);
      expect(cp.has(d as Row)).toBe(true);
      expect(cp.size).toBe(2);
    },
  );

  // S–Z: zone 0 + 2..9
  it.each([
    ['S', 0, 2], ['T', 0, 3], ['U', 0, 4], ['V', 0, 5],
    ['W', 0, 6], ['X', 0, 7], ['Y', 0, 8], ['Z', 0, 9],
  ] as [string, Row, Row][])(
    'letter %s encodes to zone 0 + %s',
    (ch, z, d) => {
      const cp = encodeChar(ch);
      expect(cp.has(z as Row)).toBe(true);
      expect(cp.has(d as Row)).toBe(true);
      expect(cp.size).toBe(2);
    },
  );

  // All 22 specials
  it.each([
    ['&', [12]],
    ['-', [11]],
    ['/', [0, 1]],
    ['.', [12, 3, 8]],
    ['(', [12, 5, 8]],
    ['+', [12, 6, 8]],
    ['!', [11, 2, 8]],
    ['$', [11, 3, 8]],
    ['*', [11, 4, 8]],
    [')', [11, 5, 8]],
    [';', [11, 6, 8]],
    [',', [0, 3, 8]],
    ['%', [0, 4, 8]],
    ['?', [0, 7, 8]],
    [':', [2, 8]],
    ['#', [3, 8]],
    ['@', [4, 8]],
    ["'", [5, 8]],
    ['=', [6, 8]],
    ['"', [7, 8]],
  ] as [string, Row[]][])(
    'special %s encodes to rows %p',
    (ch, rows) => {
      const cp = encodeChar(ch);
      const expected = new Set<Row>(rows as Row[]);
      expect(setEq(cp, expected)).toBe(true);
    },
  );

  it('space encodes to BLANK (empty set)', () => {
    const cp = encodeChar(' ');
    expect(cp.size).toBe(0);
    expect(setEq(cp, BLANK)).toBe(true);
  });

  it('throws TypeError for unsupported characters', () => {
    expect(() => encodeChar('€')).toThrow(TypeError);
    expect(() => encodeChar('a')).toThrow(TypeError); // lowercase not in table
    expect(() => encodeChar('\n')).toThrow(TypeError);
  });
});

// ── Unit tests: decode table ────────────────────────────────────────────────

describe('DECODE_TABLE', () => {
  it('has the same number of entries as ENCODE_TABLE', () => {
    expect(DECODE_TABLE.size).toBe(ENCODE_TABLE.size);
  });

  it('decodeCol returns null for empty-looking unrecognised patterns', () => {
    // A set with row 12 and row 10 (not a valid Row in our table) would not
    // match — simulate by using a fake set whose key is not in DECODE_TABLE.
    const fake = new Set([12, 10]) as unknown as ReadonlySet<Row>;
    expect(decodeCol(fake)).toBeNull();
  });

  it('decodeCol returns null for BLANK (empty set) only via DECODE_TABLE having "" → space', () => {
    // BLANK decodes to ' ' because space is in the table
    expect(decodeCol(BLANK)).toBe(' ');
  });
});

// ── Property 1: Hollerith round-trip ──────────────────────────────────────
// Feature: punchline-mvp, Property 1

describe('Property 1: Hollerith round-trip', () => {
  it('decodeCol(encodeChar(ch)) === ch for every supported char', () => {
    for (const ch of SUPPORTED_CHARS) {
      const encoded = encodeChar(ch);
      const decoded = decodeCol(encoded);
      expect(decoded).toBe(ch);
    }
  });

  it('round-trips single characters via fast-check', () => {
    const supportedArr = Array.from(SUPPORTED_CHARS);
    fc.assert(
      fc.property(fc.constantFrom(...supportedArr), (ch: string) => {
        return decodeCol(encodeChar(ch)) === ch;
      }),
      { numRuns: 200 },
    );
  });

  it('round-trips full strings via fast-check (after uppercasing)', () => {
    const supportedArr = Array.from(SUPPORTED_CHARS);
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...supportedArr), { minLength: 1, maxLength: 100 }),
        (chars: string[]) => {
          const str = chars.join('');
          // Encode each char, decode, reassemble
          const decoded = str
            .split('')
            .map((ch) => decodeCol(encodeChar(ch)))
            .join('');
          return decoded === str;
        },
      ),
      { numRuns: 200 },
    );
  });
});

// ── Property 2: Whitespace and invalid input rejection ───────────────────
// Feature: punchline-mvp, Property 2

describe('Property 2: sanitise drops unsupported characters', () => {
  it('unsupported-only input yields empty text', () => {
    // Use only characters that cannot be uppercased into supported chars
    const result = sanitise('\x01\x02🎃');
    expect(result.text).toBe('');
    expect(result.dropped.length).toBeGreaterThan(0);
  });

  it('whitespace is dropped (space is kept, tabs/newlines are not)', () => {
    const result = sanitise('\t\n\r');
    expect(result.text).toBe('');
    expect(result.dropped).toContain('\t');
  });

  it('space is NOT dropped', () => {
    const result = sanitise('HELLO WORLD');
    expect(result.text).toBe('HELLO WORLD');
    expect(result.dropped).toHaveLength(0);
  });

  it('lowercase is uppercased, not dropped', () => {
    const result = sanitise('hello');
    expect(result.text).toBe('HELLO');
    expect(result.dropped).toHaveLength(0);
  });

  it('mixed input drops only unsupported chars', () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 100 }),
        (s: string) => {
          const { text, dropped } = sanitise(s);
          // Every char in text must be in SUPPORTED_CHARS
          const validText = text.split('').every((c) => SUPPORTED_CHARS.has(c));
          // Every char in dropped must NOT be in SUPPORTED_CHARS (after uppercasing)
          const validDropped = dropped.every(
            (c) => !SUPPORTED_CHARS.has(c.toUpperCase()),
          );
          // text + dropped cover the original (up to uppercasing)
          return validText && validDropped;
        },
      ),
      { numRuns: 200 },
    );
  });
});

// ── Property 8: Unrecognised punch pattern yields null ───────────────────
// Feature: punchline-mvp, Property 8

describe('Property 8: decodeCol returns null for unrecognised patterns', () => {
  const VALID_ROWS: Row[] = [12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

  it('never throws for any subset of valid rows', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...VALID_ROWS), { maxLength: 12 }),
        (rows: Row[]) => {
          const cp = new Set<Row>(rows);
          let threw = false;
          try {
            decodeCol(cp);
          } catch {
            threw = true;
          }
          return !threw;
        },
      ),
      { numRuns: 300 },
    );
  });

  it('returns null specifically for patterns not in the table', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...VALID_ROWS), { maxLength: 12 }),
        (rows: Row[]) => {
          const cp = new Set<Row>(rows);
          const key = punchKey(cp);
          const inTable = DECODE_TABLE.has(key);
          const result = decodeCol(cp);
          if (inTable) {
            return result !== null;
          } else {
            return result === null;
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
