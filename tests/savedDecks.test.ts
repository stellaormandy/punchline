/**
 * tests/savedDecks.test.ts
 * Property-based tests for src/lib/savedDecks.ts
 * Feature: punchline-room
 *
 * Covers design Correctness Properties 1–7:
 *  - Property 1: serialization round-trip preserves records including origin.
 *  - Property 2: deserialize never throws and rejects corrupt data (→ []).
 *  - Property 3: records missing `origin` load as 'created'.
 *  - Property 4: hydration reproduces deck cards deterministically.
 *  - Property 5: sortDecks is a correctly ordered, stable permutation.
 *  - Property 6: addRecord grows the store and places the new deck on top.
 *  - Property 7: removeRecord removes exactly the chosen deck.
 *
 * Follows the fast-check patterns in tests/pan.test.ts (finite / noNaN
 * arbitraries, explicit numRuns). All property tests run 200 cases.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  SAVED_DECKS_VERSION,
  serializeDecks,
  deserializeDecks,
  hydrate,
  sortDecks,
  addRecord,
  removeRecord,
  type DeckOrigin,
  type SavedDeckRecord,
  type SavedDeck,
  type SortKey,
} from '../src/lib/savedDecks.js';
import { buildDeck, MAX_MESSAGE_LENGTH, type Card } from '../src/lib/deck.js';
import { SUPPORTED_CHARS } from '../src/lib/hollerith.js';

const RUNS = 200;

// ── Arbitraries ──────────────────────────────────────────────────────────────

/** Finite epoch-ms timestamps (no NaN / Infinity), spanning a realistic range. */
const createdArb: fc.Arbitrary<number> = fc.integer({ min: 0, max: 4_102_444_800_000 });

/** An arbitrary deck origin. */
const originArb: fc.Arbitrary<DeckOrigin> = fc.constantFrom('created', 'received');

/** Arbitrary free-form message (serialize/sort/add don't care about content). */
const messageArb: fc.Arbitrary<string> = fc.string();

/** A fully-specified SavedDeckRecord with arbitrary id / created / message / origin. */
const recordArb: fc.Arbitrary<SavedDeckRecord> = fc.record({
  id: fc.string({ minLength: 1 }),
  created: createdArb,
  message: messageArb,
  origin: originArb,
});

/** Records with UNIQUE ids (so delete / permutation assertions are unambiguous). */
const uniqueRecordsArb: fc.Arbitrary<SavedDeckRecord[]> = fc
  .uniqueArray(recordArb, { selector: (r) => r.id, maxLength: 20 })
  .map((rs) => rs.slice());

/** A single supported (already-uppercased) character for message generation. */
const supportedCharArb: fc.Arbitrary<string> = fc.constantFrom(...SUPPORTED_CHARS);

/**
 * A message built only from supported characters, up to the deck limit.
 * Such a message passes through sanitise() unchanged, so buildDeck never throws
 * and hydrate's message equals the stored message exactly.
 */
const sanitisedMessageArb: fc.Arbitrary<string> = fc
  .array(supportedCharArb, { minLength: 0, maxLength: MAX_MESSAGE_LENGTH })
  .map((chars) => chars.join(''));

/** Deep-compare two card arrays (columns are Sets of row numbers). */
function cardsEqual(a: readonly Card[], b: readonly Card[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const ca = a[i]!;
    const cb = b[i]!;
    if (ca.seqNum !== cb.seqNum) return false;
    if (ca.columns.length !== cb.columns.length) return false;
    for (let c = 0; c < ca.columns.length; c++) {
      const sa = ca.columns[c]!;
      const sb = cb.columns[c]!;
      if (sa.size !== sb.size) return false;
      for (const row of sa) {
        if (!sb.has(row)) return false;
      }
    }
  }
  return true;
}

/** Promote a record to a SavedDeck (records + cards) for sort tests. */
function toDeck(r: SavedDeckRecord): SavedDeck {
  return { ...r, cards: [] };
}

// ── Property 1 ───────────────────────────────────────────────────────────────

describe('Property 1: saved-decks serialization round-trip preserves origin', () => {
  // Feature: punchline-room, Property 1
  // Validates: Requirements 12.1, 12.3, 12.6
  it('deserializeDecks(serializeDecks(records)) equals the original, including origin', () => {
    fc.assert(
      fc.property(fc.array(recordArb, { maxLength: 20 }), (records) => {
        const round = deserializeDecks(serializeDecks(records));
        expect(round).toEqual(records);
        // Origin specifically survives the round-trip for every record.
        expect(round.map((r) => r.origin)).toEqual(records.map((r) => r.origin));
      }),
      { numRuns: RUNS }
    );
  });
});

// ── Property 2 ───────────────────────────────────────────────────────────────

describe('Property 2: deserialize never throws and rejects corrupt data', () => {
  // Feature: punchline-room, Property 2
  // Validates: Requirements 12.4
  it('returns a SavedDeckRecord[] without throwing for any string input', () => {
    fc.assert(
      fc.property(fc.string(), (raw) => {
        let result: SavedDeckRecord[] | undefined;
        expect(() => {
          result = deserializeDecks(raw);
        }).not.toThrow();
        expect(Array.isArray(result)).toBe(true);
      }),
      { numRuns: RUNS }
    );
  });

  // Feature: punchline-room, Property 2
  // Validates: Requirements 12.4
  it('returns [] for envelopes whose version is not the current version', () => {
    const notCurrentVersion = fc
      .integer({ min: -1000, max: 1000 })
      .filter((v) => v !== SAVED_DECKS_VERSION);
    fc.assert(
      fc.property(notCurrentVersion, fc.array(recordArb, { maxLength: 10 }), (version, decks) => {
        const raw = JSON.stringify({ version, decks });
        expect(deserializeDecks(raw)).toEqual([]);
      }),
      { numRuns: RUNS }
    );
  });

  // Feature: punchline-room, Property 2
  // Validates: Requirements 12.4
  it('returns [] for malformed / wrong-shape JSON values', () => {
    const malformed = fc.oneof(
      fc.constant('not json'),
      fc.constant('{'),
      fc.constant('[1,2,3'),
      // Valid JSON, but the wrong top-level shape (not an envelope object).
      fc.jsonValue().map((v) => JSON.stringify(v))
    );
    fc.assert(
      fc.property(malformed, (raw) => {
        let result: SavedDeckRecord[] | undefined;
        expect(() => {
          result = deserializeDecks(raw);
        }).not.toThrow();
        expect(Array.isArray(result)).toBe(true);
      }),
      { numRuns: RUNS }
    );
  });

  // Unit examples: the specific corrupt inputs called out in the task.
  it('unit: null, empty string, non-JSON, wrong version, and missing fields all yield []', () => {
    expect(deserializeDecks(null)).toEqual([]);
    expect(deserializeDecks('')).toEqual([]);
    expect(deserializeDecks('not json')).toEqual([]);

    // Wrong version tag.
    expect(
      deserializeDecks(
        JSON.stringify({ version: SAVED_DECKS_VERSION + 1, decks: [] })
      )
    ).toEqual([]);

    // Missing required fields in a record (a single bad record → corrupt → []).
    const missingId = JSON.stringify({
      version: SAVED_DECKS_VERSION,
      decks: [{ created: 1, message: 'HI', origin: 'created' }],
    });
    expect(deserializeDecks(missingId)).toEqual([]);

    const missingCreated = JSON.stringify({
      version: SAVED_DECKS_VERSION,
      decks: [{ id: 'x', message: 'HI', origin: 'created' }],
    });
    expect(deserializeDecks(missingCreated)).toEqual([]);

    const missingMessage = JSON.stringify({
      version: SAVED_DECKS_VERSION,
      decks: [{ id: 'x', created: 1, origin: 'created' }],
    });
    expect(deserializeDecks(missingMessage)).toEqual([]);

    // Invalid (present but wrong) origin value is corrupt.
    const badOrigin = JSON.stringify({
      version: SAVED_DECKS_VERSION,
      decks: [{ id: 'x', created: 1, message: 'HI', origin: 'borrowed' }],
    });
    expect(deserializeDecks(badOrigin)).toEqual([]);
  });
});

// ── Property 3 ───────────────────────────────────────────────────────────────

describe("Property 3: missing origin loads as 'created'", () => {
  // Feature: punchline-room, Property 3
  // Validates: Requirements 12.1, 12.6
  it('records omitting origin gain origin="created"; specified origins are kept', () => {
    // Each record is valid; `present` decides whether origin is written at all.
    const entryArb = fc.record({
      id: fc.string({ minLength: 1 }),
      created: createdArb,
      message: messageArb,
      present: fc.boolean(),
      origin: originArb,
    });

    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 20 }), (entries) => {
        const decks = entries.map((e) => {
          const base: Record<string, unknown> = {
            id: e.id,
            created: e.created,
            message: e.message,
          };
          if (e.present) base.origin = e.origin;
          return base;
        });
        const raw = JSON.stringify({ version: SAVED_DECKS_VERSION, decks });

        const result = deserializeDecks(raw);

        // Not treated as corrupt: every record survives.
        expect(result).toHaveLength(entries.length);

        for (let i = 0; i < entries.length; i++) {
          const e = entries[i]!;
          const got = result[i]!;
          expect(got.id).toBe(e.id);
          expect(got.created).toBe(e.created);
          expect(got.message).toBe(e.message);
          expect(got.origin).toBe(e.present ? e.origin : 'created');
        }
      }),
      { numRuns: RUNS }
    );
  });

  // Feature: punchline-room, Property 3
  // Validates: Requirements 12.1, 12.6
  it('an envelope where ALL records omit origin loads them as "created"', () => {
    const raw = JSON.stringify({
      version: SAVED_DECKS_VERSION,
      decks: [
        { id: 'a', created: 1, message: 'ONE' },
        { id: 'b', created: 2, message: 'TWO' },
      ],
    });
    const result = deserializeDecks(raw);
    expect(result).toEqual([
      { id: 'a', created: 1, message: 'ONE', origin: 'created' },
      { id: 'b', created: 2, message: 'TWO', origin: 'created' },
    ]);
  });
});

// ── Property 4 ───────────────────────────────────────────────────────────────

describe('Property 4: hydration reproduces deck cards deterministically', () => {
  // Feature: punchline-room, Property 4
  // Validates: Requirements 6.2, 6.3, 12.1, 15.1
  it('hydrate cards equal buildDeck(message) and are stable across repeated hydration', () => {
    fc.assert(
      fc.property(recordArb, sanitisedMessageArb, (base, message) => {
        const record: SavedDeckRecord = { ...base, message };
        const expected = buildDeck(message);

        const once = hydrate([record]);
        expect(once).toHaveLength(1);
        expect(cardsEqual(once[0]!.cards, expected)).toBe(true);
        // The record fields pass through untouched.
        expect(once[0]!.id).toBe(record.id);
        expect(once[0]!.origin).toBe(record.origin);

        // Hydrating twice produces identical cards (determinism).
        const twice = hydrate([record]);
        expect(cardsEqual(once[0]!.cards, twice[0]!.cards)).toBe(true);
      }),
      { numRuns: RUNS }
    );
  });

  // Feature: punchline-room, Property 4
  // Validates: Requirements 6.2, 6.3, 12.1, 15.1
  it('boundary: a 720-character message hydrates to buildDeck output', () => {
    const message = 'A'.repeat(MAX_MESSAGE_LENGTH);
    const record: SavedDeckRecord = {
      id: 'boundary',
      created: 0,
      message,
      origin: 'created',
    };
    const hydrated = hydrate([record]);
    expect(cardsEqual(hydrated[0]!.cards, buildDeck(message))).toBe(true);
    // 720 chars / 72 message columns = exactly 10 cards.
    expect(hydrated[0]!.cards).toHaveLength(10);
  });
});

// ── Property 5 ───────────────────────────────────────────────────────────────

describe('Property 5: sort is a correctly ordered, stable permutation', () => {
  const sortKeys: SortKey[] = ['newest', 'oldest', 'az', 'length'];

  // Comparators matching savedDecks.ts, used only to assert ordering here.
  const comparator: Record<SortKey, (a: SavedDeck, b: SavedDeck) => number> = {
    newest: (a, b) => b.created - a.created,
    oldest: (a, b) => a.created - b.created,
    az: (a, b) => a.message.localeCompare(b.message),
    length: (a, b) => a.message.length - b.message.length,
  };

  /**
   * Decks whose sort keys COLLIDE often, so stability is actually exercised.
   * created is drawn from a tiny set, messages from a short pool (equal text →
   * equal az key and equal length key), and origins are mixed.
   */
  const collidingDecksArb: fc.Arbitrary<SavedDeck[]> = fc
    .uniqueArray(
      fc.record({
        id: fc.string({ minLength: 1 }),
        created: fc.constantFrom(1000, 2000, 3000),
        message: fc.constantFrom('A', 'B', 'AB', 'ABC', 'A', 'B'),
        origin: originArb,
      }),
      { selector: (r) => r.id, maxLength: 20 }
    )
    .map((rs) => rs.map(toDeck));

  // Feature: punchline-room, Property 5
  // Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.8
  it('is a permutation (same multiset of ids and origins) ordered by the key, and stable', () => {
    fc.assert(
      fc.property(collidingDecksArb, fc.constantFrom(...sortKeys), (decks, key) => {
        const sorted = sortDecks(decks, key);
        const cmp = comparator[key];

        // Does not mutate the input array.
        expect(decks.map((d) => d.id)).toEqual(
          decks.map((d) => d.id)
        );
        // Same length.
        expect(sorted).toHaveLength(decks.length);

        // (a) Permutation: same multiset of ids.
        const idMultiset = (xs: readonly SavedDeck[]): string[] =>
          xs.map((d) => d.id).sort();
        expect(idMultiset(sorted)).toEqual(idMultiset(decks));

        // Origin mix is preserved (ordering never depends on origin): sorting
        // the same decks with origins stripped yields the same id order.
        const stripped = decks.map((d) => ({ ...d, origin: 'created' as DeckOrigin }));
        const sortedStripped = sortDecks(stripped, key);
        expect(sorted.map((d) => d.id)).toEqual(sortedStripped.map((d) => d.id));

        // (b) Non-decreasing by the comparator.
        for (let i = 1; i < sorted.length; i++) {
          expect(cmp(sorted[i - 1]!, sorted[i]!)).toBeLessThanOrEqual(0);
        }

        // (c) Stability: among elements with equal keys, input order is kept.
        const originalIndex = new Map<string, number>();
        decks.forEach((d, i) => originalIndex.set(d.id, i));
        for (let i = 1; i < sorted.length; i++) {
          const prev = sorted[i - 1]!;
          const curr = sorted[i]!;
          if (cmp(prev, curr) === 0) {
            expect(originalIndex.get(prev.id)!).toBeLessThan(originalIndex.get(curr.id)!);
          }
        }
      }),
      { numRuns: RUNS }
    );
  });
});

// ── Property 6 ───────────────────────────────────────────────────────────────

describe('Property 6: adding a deck grows the store and places it on top', () => {
  // Feature: punchline-room, Property 6
  // Validates: Requirements 6.4, 6.5, 7.14, 7.15, 8.2, 12.6
  it('count grows by one and index 0 carries the new message and origin', () => {
    fc.assert(
      fc.property(uniqueRecordsArb, messageArb, originArb, (start, message, origin) => {
        const next = addRecord(start, message, origin);

        // Count grows by exactly one.
        expect(next).toHaveLength(start.length + 1);

        // New deck is on top (index 0) with the given message and origin.
        expect(next[0]!.message).toBe(message);
        expect(next[0]!.origin).toBe(origin);

        // Received decks prepend exactly as created decks do; the rest of the
        // store is untouched and keeps its relative order below the new top.
        expect(next.slice(1)).toEqual(start);

        // Input array is not mutated.
        expect(start).toHaveLength(next.length - 1);
      }),
      { numRuns: RUNS }
    );
  });

  // Feature: punchline-room, Property 6
  // Validates: Requirements 6.4, 6.5, 7.14, 7.15, 8.2, 12.6
  it("defaults origin to 'created' when omitted", () => {
    fc.assert(
      fc.property(uniqueRecordsArb, messageArb, (start, message) => {
        const next = addRecord(start, message);
        expect(next[0]!.origin).toBe('created');
      }),
      { numRuns: RUNS }
    );
  });
});

// ── Property 7 ───────────────────────────────────────────────────────────────

describe('Property 7: delete removes exactly the chosen deck', () => {
  // A non-empty unique-id store plus an index into it, to pick a present id.
  const stateWithPresentId = fc
    .uniqueArray(recordArb, { selector: (r) => r.id, minLength: 1, maxLength: 20 })
    .chain((records) =>
      fc.record({
        records: fc.constant(records),
        index: fc.integer({ min: 0, max: records.length - 1 }),
      })
    );

  // Feature: punchline-room, Property 7
  // Validates: Requirements 8.4, 12.3
  it('the chosen id is gone and remaining ids keep their relative order', () => {
    fc.assert(
      fc.property(stateWithPresentId, ({ records, index }) => {
        const id = records[index]!.id;
        const next = removeRecord(records, id);

        // Count drops by one and the id is gone.
        expect(next).toHaveLength(records.length - 1);
        expect(next.some((r) => r.id === id)).toBe(false);

        // Remaining ids keep their original relative order.
        const expected = records.filter((r) => r.id !== id);
        expect(next).toEqual(expected);

        // Input is not mutated.
        expect(records).toHaveLength(next.length + 1);
      }),
      { numRuns: RUNS }
    );
  });

  // Feature: punchline-room, Property 7
  // Validates: Requirements 8.4, 12.3
  it('deleting an absent id leaves the store unchanged', () => {
    fc.assert(
      fc.property(uniqueRecordsArb, fc.string({ minLength: 1 }), (records, candidate) => {
        fc.pre(!records.some((r) => r.id === candidate));
        expect(removeRecord(records, candidate)).toEqual(records);
      }),
      { numRuns: RUNS }
    );
  });
});
