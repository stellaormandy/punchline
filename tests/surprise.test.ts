import { describe, expect, it } from 'vitest';
import { surpriseMessage, SURPRISE_COUNT } from '../src/lib/surprise';
import { sanitise } from '../src/lib/hollerith';
import { MAX_MESSAGE_LENGTH } from '../src/lib/deck';

describe('surprise messages', () => {
  it('only uses punchable characters and fits a deck', () => {
    for (let i = 0; i < SURPRISE_COUNT * 20; i++) {
      const m = surpriseMessage();
      const s = sanitise(m);
      expect(s.dropped).toEqual([]);
      expect(s.text).toBe(m);
      expect(m.length).toBeLessThanOrEqual(MAX_MESSAGE_LENGTH);
    }
  });
  it('avoids repeating the previous message', () => {
    const a = surpriseMessage('', () => 0);
    expect(surpriseMessage(a, (() => { let n = 0; return () => (n++ % 2 ? 0.99 : 0); })())).not.toBe(a);
  });
});
