import { describe, it, expect } from 'vitest';
import { encodeChar, explainCol, BLANK } from '../src/lib/hollerith.js';

describe('explainCol', () => {
  it('explains a zone+digit letter', () => {
    expect(explainCol(encodeChar('A'))).toBe('Row 12 + Row 1 = A');
  });

  it('explains a digit', () => {
    expect(explainCol(encodeChar('7'))).toBe('Row 7 = 7');
  });

  it('explains a three-punch special', () => {
    expect(explainCol(encodeChar('.'))).toBe('Row 12 + Row 3 + Row 8 = .');
  });

  it('explains blank as space', () => {
    expect(explainCol(BLANK)).toBe('No holes — a space');
  });

  it('returns null for unrecognised patterns', () => {
    expect(explainCol(new Set([12, 10] as never))).toBeNull();
  });
});
