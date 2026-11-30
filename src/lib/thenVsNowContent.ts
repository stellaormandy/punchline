/**
 * thenVsNowContent.ts — computed stats and friendly copy for the
 * "Then vs Now" panel shown after decoding a deck.
 *
 * All content is authored here; no company names or trademarks.
 * No React imports; pure TypeScript.
 */

import { ENCODE_TABLE } from './hollerith.js';
import { buildDeck } from './deck.js';
import { sanitise } from './hollerith.js';

// ── Types ──────────────────────────────────────────────────────────────────

export interface ThenVsNowStats {
  /** Number of punch cards the message required. */
  cards: number;
  /** Number of printable characters in the message. */
  characters: number;
  /** Total holes punched across the entire deck. */
  holes: number;
  /** UTF-8 byte count of the message (what a modern system stores). */
  utf8Bytes: number;
}

export interface ThenVsNowContent {
  stats: ThenVsNowStats;
  /** Short, friendly explanation lines for the UI. */
  lines: string[];
}

// ── Computation ────────────────────────────────────────────────────────────

/**
 * Compute stats and generate friendly copy for a decoded message.
 * Accepts raw input; sanitises internally.
 */
export function thenVsNow(message: string): ThenVsNowContent {
  const s = sanitise(message);
  const text = s.text;

  const cards = text.length > 0 ? buildDeck(text).length : 1;

  // Count holes: for each character, count how many rows were punched.
  let holes = 0;
  for (const ch of text) {
    const cp = ENCODE_TABLE.get(ch);
    if (cp) holes += cp.size;
  }

  const characters = text.length;
  const utf8Bytes = new TextEncoder().encode(text).length;

  const stats: ThenVsNowStats = { cards, characters, holes, utf8Bytes };
  return { stats, lines: generateLines(stats) };
}

// ── Copy generation ────────────────────────────────────────────────────────

function generateLines(stats: ThenVsNowStats): string[] {
  const { cards, characters, holes, utf8Bytes } = stats;
  const cardWord = cards === 1 ? 'card' : 'cards';
  const charWord = characters === 1 ? 'character' : 'characters';
  const holeWord = holes === 1 ? 'hole' : 'holes';

  return [
    `Your message is ${characters} ${charWord} long.`,
    `It needed ${cards} 80-column punch ${cardWord} and ${holes} punched ${holeWord}.`,
    `In the 1960s, a keypunch operator would have pressed a physical key for every column — ${characters} keypresses for the message alone.`,
    `Cards were fragile: a single mispunch meant starting the whole card over.`,
    `Today, the same ${characters} ${charWord} take${characters === 1 ? 's' : ''} only ${utf8Bytes} ${utf8Bytes === 1 ? 'byte' : 'bytes'} of UTF-8 storage — and can travel across the world in milliseconds.`,
    `Next time you send an instant message, spare a thought for the people who once punched every word by hand.`,
  ];
}

// ── FORBIDDEN_TERMS guard (used in tests) ──────────────────────────────────

/**
 * Terms that must never appear in generated content (trademarks, etc.).
 * Checked in unit tests.
 */
export const FORBIDDEN_TERMS: readonly string[] = [
  'IBM',
  'Hollerith Card',
  'Keypunch 029',
];
