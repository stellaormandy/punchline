/**
 * stations.ts — the Room's single layout source of truth.
 *
 * One `StationDef[]` constant defines where each station sits on the pannable
 * Room canvas and which compass direction it occupies relative to the centered
 * "punchline" title. The pan clamp, mini-map, and directional arrow hints all
 * derive from this constant so there is exactly one place that fixes the
 * spatial layout (Requirement 1.1).
 *
 * Pure TypeScript: no React, no DOM. World coordinates are in canvas pixels
 * with the origin (0, 0) at the center title, x increasing right and y
 * increasing down (screen convention).
 */

/** The six stations, each mapping to one existing capability. */
export type StationId =
  | 'keypunch'
  | 'reader'
  | 'stack'
  | 'tape'
  | 'printer'
  | 'sorter';

/** Compass direction of a station from the center title. */
export type StationDir =
  | 'left'
  | 'up'
  | 'top-right'
  | 'right'
  | 'bottom-right'
  | 'down';

/** One station's placement and identity, defined once in the layout constant. */
export interface StationDef {
  /** Stable station identifier. */
  id: StationId;
  /** Human-readable label for the mini-map and accessible names. */
  label: string;
  /** Canvas position of the station's center, in world px (origin at title). */
  pos: { x: number; y: number };
  /** Compass direction from center, used for arrow hints / mini-map. */
  dir: StationDir;
}

/**
 * World-pixel spacing of the station ring from the center title. Stations are
 * placed roughly a viewport away from the title so each is its own screen.
 */
const SPREAD_X = 1200;
const SPREAD_Y = 900;

/**
 * The single source of truth for the Room layout. Six stations placed by
 * direction around the centered "punchline" title:
 *   tape = left, printer = up, stack = top-right,
 *   reader = right, keypunch = bottom-right, sorter = down.
 */
export const STATIONS: readonly StationDef[] = [
  {
    id: 'tape',
    label: 'Tape Drives',
    dir: 'left',
    pos: { x: -SPREAD_X, y: 0 },
  },
  {
    id: 'printer',
    label: 'Printer',
    dir: 'up',
    pos: { x: 0, y: -SPREAD_Y },
  },
  {
    id: 'stack',
    label: 'Card Stack',
    dir: 'top-right',
    pos: { x: SPREAD_X, y: -SPREAD_Y },
  },
  {
    id: 'reader',
    label: 'Card Reader',
    dir: 'right',
    pos: { x: SPREAD_X, y: 0 },
  },
  {
    id: 'keypunch',
    label: 'Keypunch',
    dir: 'bottom-right',
    pos: { x: SPREAD_X, y: SPREAD_Y },
  },
  {
    id: 'sorter',
    label: 'Sorter',
    dir: 'down',
    pos: { x: 0, y: SPREAD_Y },
  },
] as const;

/** World position of the centered "punchline" title (Requirement 1.2). */
export const TITLE_POS: { x: number; y: number } = { x: 0, y: 0 };

/**
 * Axis-aligned bounding box of the station layout in world px, derived from
 * the station positions. The pan clamp uses this so the view cannot move into
 * empty space beyond the outermost stations (Requirement 1.8).
 */
export interface LayoutExtent {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Compute the world-coordinate extent that spans every station and the title. */
export function layoutExtent(
  stations: readonly StationDef[] = STATIONS,
): LayoutExtent {
  const xs = [TITLE_POS.x, ...stations.map((s) => s.pos.x)];
  const ys = [TITLE_POS.y, ...stations.map((s) => s.pos.y)];
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

/** A compass arrow direction used to move keyboard focus between stations. */
export type NavDir = 'left' | 'right' | 'up' | 'down';

/**
 * Pick the station that best matches moving in a compass `dir` from the station
 * at `fromIndex`, using the fixed layout positions as the single source of
 * truth. Candidates are the stations that lie on the correct side along the
 * dominant axis of `dir`; among them the nearest by straight-line distance
 * wins, which keeps arrow-key focus movement spatially intuitive (Requirement
 * 4.3). Returns the chosen station's index, or `null` when nothing lies in that
 * direction (so the caller can leave focus where it is).
 *
 * Pure: depends only on the layout positions, no React or DOM.
 */
export function nextStationInDir(
  stations: readonly StationDef[],
  fromIndex: number,
  dir: NavDir,
): number | null {
  const from = stations[fromIndex];
  if (!from) return null;

  let best: number | null = null;
  let bestDist = Infinity;

  for (let i = 0; i < stations.length; i++) {
    if (i === fromIndex) continue;
    const to = stations[i]!;
    const dx = to.pos.x - from.pos.x;
    const dy = to.pos.y - from.pos.y;

    // Require the candidate to lie on the correct side along the dir's axis.
    const onSide =
      dir === 'left'
        ? dx < 0
        : dir === 'right'
          ? dx > 0
          : dir === 'up'
            ? dy < 0
            : dy > 0;
    if (!onSide) continue;

    const dist = Math.hypot(dx, dy);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }

  return best;
}
