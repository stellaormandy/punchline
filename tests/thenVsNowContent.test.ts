/**
 * tests/thenVsNowContent.test.ts
 * Unit tests for src/lib/thenVsNowContent.ts
 * Feature: punchline-mvp
 */

import { describe, it, expect } from 'vitest';
import { thenVsNow, FORBIDDEN_TERMS } from '../src/lib/thenVsNowContent.js';

describe('thenVsNow', () => {
  it('computes cards, characters, holes, and UTF-8 bytes for a simple message', () => {
    const { stats } = thenVsNow('HI');
    expect(stats.characters).toBe(2);
    expect(stats.cards).toBe(1);
    // H = 12+1 (2 holes), I = 12+9 (2 holes)
    expect(stats.holes).toBe(4);
    expect(stats.utf8Bytes).toBe(2);
  });

  it('utf8Bytes matches TextEncoder for every message', () => {
    for (const msg of ['A', 'HELLO WORLD', 'X'.repeat(100), '123 + 456 = 579']) {
      const { stats } = thenVsNow(msg);
      expect(stats.utf8Bytes).toBe(new TextEncoder().encode(msg).length);
    }
  });

  it('counts cards correctly across the 72-char boundary', () => {
    const { stats } = thenVsNow('A'.repeat(72));
    expect(stats.cards).toBe(1);
    const { stats: s2 } = thenVsNow('A'.repeat(73));
    expect(s2.cards).toBe(2);
    const { stats: s10 } = thenVsNow('A'.repeat(720));
    expect(s10.cards).toBe(10);
  });

  it('generates friendly lines mentioning the card count', () => {
    const { lines, stats } = thenVsNow('HELLO');
    expect(lines.length).toBeGreaterThan(3);
    const joined = lines.join(' ');
    expect(joined).toContain(`${stats.cards}`);
    expect(joined).toContain('80-column');
  });

  it('contains no forbidden terms in any generated line', () => {
    for (const msg of ['HELLO', 'WORLD 123', 'A'.repeat(200)]) {
      const { lines, stats } = thenVsNow(msg);
      const all = lines.join(' ');
      for (const term of FORBIDDEN_TERMS) {
        expect(all).not.toContain(term);
      }
      void stats;
    }
  });
});
