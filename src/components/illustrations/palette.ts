/**
 * palette.ts — the single source of truth for the flat machine-illustration
 * palette (Requirement 17.3, product steering "Machine illustration style").
 *
 * Flat fills only — no gradients. Every hand-authored station SVG draws from
 * these tokens so the whole Room shares one palette. Punch cards use the tan /
 * cream tokens. No other colours are introduced in the illustrations.
 */

export const MACHINE_PALETTE = {
  /** Cool grey — machine bodies / cabinets. */
  coolGrey: '#CAD1D8',
  /** Cream — light cabinet faces and card stock. */
  cream: '#F8F7F2',
  /** Charcoal — head units, dark panels. */
  charcoal: '#545454',
  /** Near-black — reels, holes, deep shadow fills. */
  nearBlack: '#1B1A18',
  /** Tan — punch cards and tan reels. */
  tan: '#E4CFB4',
  /** Mid grey — secondary surfaces, thin outlines. */
  midGrey: '#B4B4B4',
  /** Signature blue — single accent (vacuum tape stripe, printer detail). */
  blue: '#1D49A7',
} as const;

export type MachinePaletteKey = keyof typeof MACHINE_PALETTE;
