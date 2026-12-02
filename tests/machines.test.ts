/**
 * tests/machines.test.ts — pure helpers for the sorter, printer and tape drive.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { POCKETS, PRINT_WIDTH, pocketForChar, printLines, tapeInches } from '../src/lib/machines.js';
import { SUPPORTED_CHARS } from '../src/lib/hollerith.js';

describe('sorter pockets', () => {
  it('has 13 pockets', () => {
    expect(POCKETS).toHaveLength(13);
  });

  it('drops digits into their own pocket', () => {
    for (const d of '0123456789') expect(pocketForChar(d)).toBe(Number(d));
  });

  it('drops letters into their digit-punch pocket (A=1, J=1, S=2, Z=9)', () => {
    expect(pocketForChar('A')).toBe(1);
    expect(pocketForChar('J')).toBe(1);
    expect(pocketForChar('S')).toBe(2);
    expect(pocketForChar('Z')).toBe(9);
  });

  it('sends blanks to the reject pocket', () => {
    expect(pocketForChar(' ')).toBe('R');
    expect(pocketForChar(undefined)).toBe('R');
  });

  it('always picks one of the 13 pockets (property)', () => {
    fc.assert(
      fc.property(fc.constantFrom(...SUPPORTED_CHARS), (ch) => {
        expect(POCKETS).toContain(pocketForChar(ch));
      }),
    );
  });
});

describe('printer lines', () => {
  it('never exceeds the line width and keeps every word, in order (property)', () => {
    const word = fc.stringMatching(/^[A-Z0-9]{1,40}$/);
    fc.assert(
      fc.property(fc.array(word, { maxLength: 30 }), (words) => {
        const message = words.join(' ');
        const lines = printLines(message);
        for (const l of lines) expect(l.length).toBeLessThanOrEqual(PRINT_WIDTH);
        expect(lines.join('').replace(/ /g, '')).toBe(message.replace(/ /g, ''));
      }),
    );
  });

  it('prints nothing for an empty message', () => {
    expect(printLines('')).toEqual([]);
  });
});

describe('tape length', () => {
  it('is proportional to message length', () => {
    expect(tapeInches('')).toBe(0);
    expect(tapeInches('A'.repeat(556))).toBeCloseTo(1);
  });
});
