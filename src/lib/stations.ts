/**
 * stations.ts — the Room's single layout source of truth.
 *
 * One `StationDef[]` constant defines where each station sits on the pannable
 * Room canvas and which compass direction it occupies relative to the centered
 * "punchline" title. The pan clamp, mini-map, and directional arrow hints all
 * derive from this constant so there is exactly one place that fixes the
 * spatial layout (Requirement 1.1).
 *
 * The six stations and the center title are laid out as a **bento grid**: a
 * tightly packed arrangement of rounded-rectangle tiles of varying sizes with
 * small even gaps and no empty space between tiles (Requirements 1.19–1.31).
 * Each station carries a world-space tile rect (`tile`), and its `pos` (center)
 * is derived from that rect so all existing center-based snap/focus math keeps
 * working unchanged. `layoutExtent` spans the tile rects (the full bento
 * bounding box), not just the centers.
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

/**
 * A rounded-rectangle station tile in world px: top-left corner + size.
 * `x`/`y` are the tile's top-left corner and `w`/`h` its width/height.
 */
export interface TileRect {
  /** Left edge (world px). */
  x: number;
  /** Top edge (world px). */
  y: number;
  /** Width (world px). */
  w: number;
  /** Height (world px). */
  h: number;
}

/** One station's placement and identity, defined once in the layout constant. */
export interface StationDef {
  /** Stable station identifier. */
  id: StationId;
  /** Human-readable label for the mini-map and accessible names. */
  label: string;
  /**
   * The station's bento tile in world px (position + size). This is the single
   * source of truth; `pos` is derived as the tile's center so all existing
   * center-based snap/focus math keeps working.
   */
  tile: TileRect;
  /** Canvas position of the station's center, in world px (= tile center). */
  pos: { x: number; y: number };
  /** Compass direction from center, used for arrow hints / mini-map. */
  dir: StationDir;
}

/** The center of a tile rect, in world px. */
function tileCenter(tile: TileRect): { x: number; y: number } {
  return { x: tile.x + tile.w / 2, y: tile.y + tile.h / 2 };
}

/**
 * The single source of truth for the Room layout. Six stations placed as a
 * bento grid of rounded-rectangle tiles around the centered "punchline" title
 * (a uniform GAP of 40 world px separates adjacent tiles, with no overlaps):
 *   tape = left (full left column), printer = up (top-middle),
 *   stack = top-right, reader = right (middle-right),
 *   sorter = down (bottom-middle), keypunch = bottom-right.
 *
 * Each station's `pos` is its tile's center, so the direction assignments and
 * all center-based snap/focus/`nextStationInDir` math are unchanged.
 */
export const STATIONS: readonly StationDef[] = (
  [
    {
      id: 'tape',
      label: 'Tape Drives',
      dir: 'left',
      tile: { x: -920, y: -660, w: 560, h: 1320 },
    },
    {
      id: 'printer',
      label: 'Printer',
      dir: 'up',
      tile: { x: -320, y: -660, w: 640, h: 440 },
    },
    {
      id: 'stack',
      label: 'Card Stack',
      dir: 'top-right',
      tile: { x: 360, y: -660, w: 560, h: 440 },
    },
    {
      id: 'reader',
      label: 'Card Reader',
      dir: 'right',
      tile: { x: 360, y: -180, w: 560, h: 360 },
    },
    {
      id: 'sorter',
      label: 'Sorter',
      dir: 'down',
      tile: { x: -320, y: 220, w: 640, h: 440 },
    },
    {
      id: 'keypunch',
      label: 'Keypunch',
      dir: 'bottom-right',
      tile: { x: 360, y: 220, w: 560, h: 440 },
    },
  ] as const
).map((s) => ({ ...s, pos: tileCenter(s.tile) }));

/**
 * The center/home tile in world px. The title holds the arrow hints and
 * resolves to the Home_View; it is the home tile, **not** a `StationDef`
 * (dragging never "opens" the title). Its center is the world origin (0, 0).
 */
export const TITLE_TILE: TileRect = { x: -320, y: -180, w: 640, h: 360 };

/**
 * World position of the centered "punchline" title (Requirement 1.2). Equal to
 * the center of `TITLE_TILE`.
 */
export const TITLE_POS: { x: number; y: number } = tileCenter(TITLE_TILE);

/**
 * Axis-aligned bounding box of the station layout in world px, derived from
 * the station *tile rects* (plus the title tile). The pan clamp uses this so
 * the view cannot move into empty space beyond the outermost tiles
 * (Requirement 1.8).
 */
export interface LayoutExtent {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Compute the world-coordinate extent that spans every station tile rect and
 * the title tile rect: the min of each tile's `x`/`y` and the max of each
 * tile's `x + w`/`y + h`. For the bento arrangement above this is
 * `{ minX: -920, maxX: 920, minY: -660, maxY: 660 }` (Requirements 1.20, 1.21).
 */
export function layoutExtent(
  stations: readonly StationDef[] = STATIONS,
): LayoutExtent {
  const tiles: readonly TileRect[] = [TITLE_TILE, ...stations.map((s) => s.tile)];
  const lefts = tiles.map((t) => t.x);
  const rights = tiles.map((t) => t.x + t.w);
  const tops = tiles.map((t) => t.y);
  const bottoms = tiles.map((t) => t.y + t.h);
  return {
    minX: Math.min(...lefts),
    maxX: Math.max(...rights),
    minY: Math.min(...tops),
    maxY: Math.max(...bottoms),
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
