/**
 * hollerith.ts — Hollerith / 029-style punch-card encoding
 *
 * Single source of truth for encoding, decoding, and UI explanations.
 * No React imports; pure TypeScript.
 */

// ── Types ──────────────────────────────────────────────────────────────────

/** The 12 physical rows on an 80-column punch card, top to bottom. */
export type Row = 12 | 11 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/**
 * The set of rows punched in a single column.
 * An empty set means no holes — interpreted as a space.
 */
export type ColumnPunches = ReadonlySet<Row>;

/** Sentinel for a blank column (space character). */
export const BLANK: ColumnPunches = new Set<Row>();

// ── Encoding table ─────────────────────────────────────────────────────────

/**
 * Build the canonical encoding map from character → sorted row array.
 * Using a helper makes the zone patterns read clearly.
 */
function punches(...rows: Row[]): ColumnPunches {
  return new Set<Row>(rows);
}

/**
 * ENCODE_TABLE: single source of truth for 029 Hollerith code.
 * Covers digits, A–Z (three zones), and 22 special characters.
 */
export const ENCODE_TABLE: ReadonlyMap<string, ColumnPunches> = new Map([
  // ── Digits ──────────────────────────────────────────────────────────────
  ['0', punches(0)],
  ['1', punches(1)],
  ['2', punches(2)],
  ['3', punches(3)],
  ['4', punches(4)],
  ['5', punches(5)],
  ['6', punches(6)],
  ['7', punches(7)],
  ['8', punches(8)],
  ['9', punches(9)],

  // ── A–I: zone 12 + digit ─────────────────────────────────────────────────
  ['A', punches(12, 1)],
  ['B', punches(12, 2)],
  ['C', punches(12, 3)],
  ['D', punches(12, 4)],
  ['E', punches(12, 5)],
  ['F', punches(12, 6)],
  ['G', punches(12, 7)],
  ['H', punches(12, 8)],
  ['I', punches(12, 9)],

  // ── J–R: zone 11 + digit ─────────────────────────────────────────────────
  ['J', punches(11, 1)],
  ['K', punches(11, 2)],
  ['L', punches(11, 3)],
  ['M', punches(11, 4)],
  ['N', punches(11, 5)],
  ['O', punches(11, 6)],
  ['P', punches(11, 7)],
  ['Q', punches(11, 8)],
  ['R', punches(11, 9)],

  // ── S–Z: zone 0 + digit ──────────────────────────────────────────────────
  // (S starts at 0+2 because 0+0 = '0' digit and 0+1 = '/')
  ['S', punches(0, 2)],
  ['T', punches(0, 3)],
  ['U', punches(0, 4)],
  ['V', punches(0, 5)],
  ['W', punches(0, 6)],
  ['X', punches(0, 7)],
  ['Y', punches(0, 8)],
  ['Z', punches(0, 9)],

  // ── Special characters ───────────────────────────────────────────────────
  ['&', punches(12)],
  ['-', punches(11)],
  ['/', punches(0, 1)],
  ['.', punches(12, 3, 8)],
  ['(', punches(12, 5, 8)],
  ['+', punches(12, 6, 8)],
  ['!', punches(11, 2, 8)],
  ['$', punches(11, 3, 8)],
  ['*', punches(11, 4, 8)],
  [')', punches(11, 5, 8)],
  [';', punches(11, 6, 8)],
  [',', punches(0, 3, 8)],
  ['%', punches(0, 4, 8)],
  ['?', punches(0, 7, 8)],
  [':', punches(2, 8)],
  ['#', punches(3, 8)],
  ['@', punches(4, 8)],
  ["'", punches(5, 8)],
  ['=', punches(6, 8)],
  ['"', punches(7, 8)],
  // Space = blank column (no holes)
  [' ', BLANK],
]);

/** The set of all characters this implementation supports. */
export const SUPPORTED_CHARS: ReadonlySet<string> = new Set(ENCODE_TABLE.keys());

// ── Decode table ───────────────────────────────────────────────────────────

/**
 * Canonical key for a ColumnPunches set: sorted row numbers joined by commas.
 * Empty set → "" (blank / space).
 */
export function punchKey(punches: ColumnPunches): string {
  return Array.from(punches)
    .sort((a, b) => a - b)
    .join(',');
}

/**
 * DECODE_TABLE: derived at module load from ENCODE_TABLE.
 * Maps canonical punch key → character.
 */
export const DECODE_TABLE: ReadonlyMap<string, string> = (() => {
  const m = new Map<string, string>();
  for (const [ch, cp] of ENCODE_TABLE) {
    m.set(punchKey(cp), ch);
  }
  return m;
})();

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Encode a single character to its ColumnPunches.
 * Throws `TypeError` for characters not in the encoding table.
 * Caller is responsible for uppercasing and sanitising first.
 */
export function encodeChar(ch: string): ColumnPunches {
  const cp = ENCODE_TABLE.get(ch);
  if (cp === undefined) {
    throw new TypeError(`Character not in Hollerith table: ${JSON.stringify(ch)}`);
  }
  return cp;
}

/**
 * Decode a ColumnPunches set to a character.
 * Returns `null` for unrecognised punch patterns; never throws.
 */
export function decodeCol(punches: ColumnPunches): string | null {
  return DECODE_TABLE.get(punchKey(punches)) ?? null;
}

// ── Explanations (used by Learn/tooltip UI) ────────────────────────────────

/**
 * Human explanation of a column's punches, e.g. "Row 12 + Row 1 = A".
 * Returns null for unrecognised patterns; blank → "No holes — a space".
 */
export function explainCol(punches: ColumnPunches): string | null {
  const ch = decodeCol(punches);
  if (ch === null) return null;
  if (punches.size === 0) return 'No holes — a space';
  // Sort rows in physical top-to-bottom order: 12, 11, 0, 1, 2, …, 9
  const ROW_DISPLAY_ORDER: Row[] = [12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const rows = Array.from(punches).sort(
    (a, b) => ROW_DISPLAY_ORDER.indexOf(a) - ROW_DISPLAY_ORDER.indexOf(b),
  );
  const rowList = rows.map((r) => `Row ${r}`).join(' + ');
  return `${rowList} = ${ch === ' ' ? 'space' : ch}`;
}

// ── Sanitiser ──────────────────────────────────────────────────────────────

export interface SanitiseResult {
  /** Sanitised, uppercased text containing only supported characters. */
  text: string;
  /** Characters that were removed (deduplicated by original value). */
  dropped: string[];
}

/**
 * Uppercase input, keep only supported characters, collect everything dropped.
 * Lowercase letters are silently uppercased (not "dropped") — the UI shows a
 * gentle teaching notice about this.
 */
export function sanitise(input: string): SanitiseResult {
  const droppedSet = new Set<string>();
  let text = '';

  for (const rawCh of input) {
    const ch = rawCh.toUpperCase();
    if (SUPPORTED_CHARS.has(ch)) {
      text += ch;
    } else {
      droppedSet.add(rawCh);
    }
  }

  return { text, dropped: Array.from(droppedSet) };
}
