/**
 * machines.ts — small pure helpers behind the printer, sorter and tape drive
 * animations. No React, no DOM; fully unit/property tested.
 */

import { encodeChar, type Row } from './hollerith.js';

// ── Sorter ───────────────────────────────────────────────────────────────────

/** The 13 pockets of a card sorter, left to right: 12, 11, 0–9, and reject. */
export type Pocket = Row | 'R';
export const POCKETS: readonly Pocket[] = [12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 'R'];

/**
 * Which pocket a card drops into when the sorter reads one column.
 *
 * The sorter's brush reads a single column. On a numeric pass the card goes to
 * the pocket of its digit punch (rows 1–9). A column with only one punch (a
 * digit 0–9, or a lone zone punch like "&" or "-") goes to that row's pocket.
 * A blank column, or one with no usable punch, goes to the reject pocket.
 */
export function pocketForChar(ch: string | undefined): Pocket {
  if (!ch) return 'R';
  const punches = encodeChar(ch.toUpperCase());
  if (punches.size === 0) return 'R';
  const digit = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => punches.has(d as Row));
  if (digit !== undefined) return digit as Row;
  if (punches.size === 1) return [...punches][0]!;
  return 'R';
}

/** Pocket for a deck, reading column 1 (its first character). */
export function pocketForMessage(message: string): Pocket {
  return pocketForChar(message[0]);
}

// ── Printer ──────────────────────────────────────────────────────────────────

/** Characters per printed line on the printout strip. */
export const PRINT_WIDTH = 32;

/**
 * Break a message into printer lines of at most `width` characters, breaking
 * at spaces where possible and hard-breaking words longer than a line.
 * Joining the lines with single spaces gives back the message's words.
 */
export function printLines(message: string, width = PRINT_WIDTH): string[] {
  const words = message.split(' ').filter((w) => w.length > 0);
  const lines: string[] = [];
  let line = '';
  for (let word of words) {
    while (word.length > width) {
      if (line) {
        lines.push(line);
        line = '';
      }
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    if (!word) continue;
    if (!line) line = word;
    else if (line.length + 1 + word.length <= width) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// ── Tape ─────────────────────────────────────────────────────────────────────

/** Recording density of the tape drive, in characters per inch. */
export const TAPE_DENSITY_CPI = 556;

/** Length of tape (inches) a message takes up at `TAPE_DENSITY_CPI`. */
export function tapeInches(message: string): number {
  return message.length / TAPE_DENSITY_CPI;
}
