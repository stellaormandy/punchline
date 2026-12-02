/**
 * savedDecks.ts — localStorage schema, serialize/deserialize, hydrate, sort,
 * and pure reducer helpers for the shared saved-decks store.
 *
 * We persist the SOURCE MESSAGE plus metadata (id, created, origin) and rebuild
 * the cards with buildDeck() on load, so the encoding and image format are never
 * duplicated or re-specified here. deck.ts stays the single source of truth.
 *
 * No React imports; pure TypeScript.
 */

import { buildDeck, type Card } from './deck.js';

// ── Version & storage key ────────────────────────────────────────────────────

/** Schema version for the persisted store; bump on breaking changes. */
export const SAVED_DECKS_VERSION = 1;

/** The single localStorage key holding the entire store envelope. */
export const SAVED_DECKS_KEY = 'punchline.savedDecks.v1';

// ── Types ────────────────────────────────────────────────────────────────────

/** The recorded source of a saved deck. */
export type DeckOrigin = 'created' | 'received' | 'tape';

/**
 * The canonical record we persist. We store the SOURCE MESSAGE plus metadata
 * and rebuild cards with buildDeck() on load.
 */
export interface SavedDeckRecord {
  /** Stable unique id (e.g. crypto.randomUUID()). */
  id: string;
  /** Epoch milliseconds the deck was created. */
  created: number;
  /** The sanitised source message (already uppercased/filtered). */
  message: string;
  /**
   * Where the deck came from: 'created' when punched by the user at the
   * Keypunch station, 'received' when decoded from a friend's image at the
   * Card reader station, 'tape' when the computer punched it from a tape at
   * the Card output.
   */
  origin: DeckOrigin;
  /** Optional sender name, punched on a "FROM:" header card. */
  from?: string;
}

/** The persisted envelope written to localStorage. */
export interface SavedDecksEnvelope {
  version: number;
  decks: SavedDeckRecord[];
}

/** A deck as consumed by the UI: the record plus its rebuilt cards. */
export interface SavedDeck extends SavedDeckRecord {
  cards: Card[];
}

/** The four sort keys offered by the Sorter station. */
export type SortKey = 'newest' | 'oldest' | 'az' | 'length';

// ── Serialize / deserialize ──────────────────────────────────────────────────

/** Serialize the in-memory records to the JSON string stored in localStorage. */
export function serializeDecks(records: readonly SavedDeckRecord[]): string {
  const envelope: SavedDecksEnvelope = {
    version: SAVED_DECKS_VERSION,
    decks: records.map((r) => ({
      id: r.id,
      created: r.created,
      message: r.message,
      origin: r.origin,
      ...(r.from ? { from: r.from } : {}),
    })),
  };
  return JSON.stringify(envelope);
}

/** A valid DeckOrigin, else null. */
function coerceOrigin(value: unknown): DeckOrigin | null {
  return value === 'created' || value === 'received' || value === 'tape' ? value : null;
}

/**
 * Validate and normalise one raw record. Returns a complete SavedDeckRecord,
 * or null when the record is the wrong shape.
 *
 * Backward compatibility: a record missing `origin` (written before deck origin
 * existed) is accepted and defaulted to 'created'. A record that carries an
 * `origin` field with an invalid value is treated as corrupt (null).
 */
function parseRecord(raw: unknown): SavedDeckRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.id !== 'string') return null;
  if (typeof obj.created !== 'number' || !Number.isFinite(obj.created)) return null;
  if (typeof obj.message !== 'string') return null;

  let origin: DeckOrigin;
  if (obj.origin === undefined) {
    // Pre-origin record: default to 'created', not corrupt.
    origin = 'created';
  } else {
    const parsed = coerceOrigin(obj.origin);
    if (parsed === null) return null;
    origin = parsed;
  }

  const rec: SavedDeckRecord = { id: obj.id, created: obj.created, message: obj.message, origin };
  if (typeof obj.from === 'string' && obj.from.trim()) rec.from = obj.from;
  return rec;
}

/**
 * Parse a stored string. Returns [] on any malformed/corrupt input (never
 * throws) so the Room can start empty and keep working.
 *
 * Backward compatibility: a record that parses correctly but is missing the
 * `origin` field (written before deck origin existed) is loaded with `origin`
 * defaulted to 'created'. Unknown version tags are treated as corrupt → [].
 */
export function deserializeDecks(raw: string | null): SavedDeckRecord[] {
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (typeof parsed !== 'object' || parsed === null) return [];
  const envelope = parsed as Record<string, unknown>;

  if (envelope.version !== SAVED_DECKS_VERSION) return [];
  if (!Array.isArray(envelope.decks)) return [];

  const records: SavedDeckRecord[] = [];
  for (const entry of envelope.decks) {
    const record = parseRecord(entry);
    // A single corrupt record invalidates the store (treat as corrupt → []).
    if (record === null) return [];
    records.push(record);
  }
  return records;
}

// ── Hydration ────────────────────────────────────────────────────────────────

/** Rebuild UI decks (records + cards) from records, using buildDeck. */
export function hydrate(records: readonly SavedDeckRecord[]): SavedDeck[] {
  return records.map((r) => ({ ...r, cards: buildDeck(r.message, undefined, r.from) }));
}

// ── Sorting ──────────────────────────────────────────────────────────────────

/**
 * Comparators per sort key. Each is stable: ties keep prior relative order
 * because Array.prototype.sort is stable and we only compare the key.
 */
const COMPARATORS: Record<SortKey, (a: SavedDeck, b: SavedDeck) => number> = {
  newest: (a, b) => b.created - a.created,
  oldest: (a, b) => a.created - b.created,
  az: (a, b) => a.message.localeCompare(b.message),
  length: (a, b) => a.message.length - b.message.length,
};

/**
 * Return a NEW array sorted by the given key. Pure; does not mutate.
 * 'newest'/'oldest' by created; 'az' by message; 'length' by message length.
 * Stable for equal keys. Ordering never depends on `origin`.
 */
export function sortDecks(decks: readonly SavedDeck[], key: SortKey): SavedDeck[] {
  return [...decks].sort(COMPARATORS[key]);
}

// ── Pure reducers ────────────────────────────────────────────────────────────

/** Generate a stable unique id, with a fallback when crypto.randomUUID is absent. */
function generateId(): string {
  const c: Crypto | undefined = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (c !== undefined && typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  return `deck-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Prepend a new record with a generated id and `created` timestamp.
 * Pure with respect to the existing records array (returns a new array; does
 * not mutate the input). The new deck lands at index 0 (top of the stack),
 * regardless of origin.
 */
export function addRecord(
  records: readonly SavedDeckRecord[],
  message: string,
  origin: DeckOrigin = 'created',
  from?: string,
): SavedDeckRecord[] {
  const record: SavedDeckRecord = {
    id: generateId(),
    created: Date.now(),
    message,
    origin,
  };
  if (from && from.trim()) record.from = from.trim();
  return [record, ...records];
}

/**
 * Remove the record with the given id. Returns a new array; does not mutate.
 * Remaining records keep their relative order.
 */
export function removeRecord(
  records: readonly SavedDeckRecord[],
  id: string,
): SavedDeckRecord[] {
  return records.filter((r) => r.id !== id);
}
