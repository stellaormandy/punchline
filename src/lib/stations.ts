/**
 * stations.ts — the Room's single layout source of truth.
 *
 * One `StationDef[]` constant defines where each station sits in the
 * fit-to-screen Home_Scene. The Home_Scene viewBox, the focus-zoom target, and
 * the data-flow arrow routing all derive from this constant so there is exactly
 * one place that fixes the spatial layout (Requirement 1.1).
 *
 * The nine stations are laid out as a **free fractional arrangement** of the
 * Room (Requirements 1.2, 1.3), replacing the earlier equal-gap bento grid.
 * Each station's placement is authored as a fractional `Station_Rect`
 * (`fx, fy, fw, fh` in `0..1` of the Room); this module converts each to a
 * world-px `TileRect` in the **natural top-left Room coordinate space**
 * `[0..ROOM_W] × [0..ROOM_H]` — there is no CPU-centered translation, because
 * the Home_View no longer pans or zooms about a center (Requirements 1.5, 1.6).
 * Each station carries its world-space tile rect (`tile`) and its `pos` (center)
 * derived from that rect; `pos` is used by the Focus_Mode zoom and arrow routing.
 * `layoutExtent` spans the tile rects (the full nine-tile bounding box).
 *
 * Pure TypeScript: no React, no DOM. World coordinates are in Room pixels with
 * the origin (0, 0) at the Room's top-left corner, x increasing right and y
 * increasing down (screen convention).
 */

/** Fixed Room world size in px (fractions multiply these). */
export const ROOM_W = 1840;
export const ROOM_H = 1160;

/**
 * The nine stations, each mapping to one capability. `cpu` is a real openable
 * station that also carries the "punchline" wordmark.
 */
export type StationId =
  | 'cpu'
  | 'keypunch'
  | 'reader'
  | 'cardOutput'
  | 'stack'
  | 'tape'
  | 'tapeStorage'
  | 'printer'
  | 'sorter';

/**
 * A fractional `Station_Rect`: the tile's top-left corner + size expressed as
 * fractions (0..1) of the Room (`fx`/`fw` of `ROOM_W`, `fy`/`fh` of `ROOM_H`).
 * This is the single authored source of truth (Requirement 1.3).
 */
export interface StationRect {
  /** Left edge as a fraction of ROOM_W. */
  fx: number;
  /** Top edge as a fraction of ROOM_H. */
  fy: number;
  /** Width as a fraction of ROOM_W. */
  fw: number;
  /** Height as a fraction of ROOM_H. */
  fh: number;
}

/**
 * A station tile in world px: top-left corner + size, in the natural top-left
 * Room coordinate space. `x`/`y` are the tile's top-left corner and `w`/`h`
 * its width/height.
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
  /** Human-readable label for accessible names and the on-tile label. */
  label: string;
  /** Authored fractional rect (single source of truth; Requirement 1.3). */
  rect: StationRect;
  /**
   * The station's tile in world px (position + size), derived from `rect`
   * times the Room size. `pos` is the tile center, used by the focus zoom and
   * for routing arrows.
   */
  tile: TileRect;
  /** Canvas position of the station's center, in world px (= tile center). */
  pos: { x: number; y: number };
}

/** The center of a tile rect, in world px. */
function tileCenter(tile: TileRect): { x: number; y: number } {
  return { x: tile.x + tile.w / 2, y: tile.y + tile.h / 2 };
}

/**
 * Convert an authored fractional `Station_Rect` to a world-px `TileRect` in the
 * natural top-left Room coordinate space (no translation):
 *
 *   tile = { x: fx*ROOM_W, y: fy*ROOM_H, w: fw*ROOM_W, h: fh*ROOM_H }
 */
function rectToTile(rect: StationRect): TileRect {
  return {
    x: rect.fx * ROOM_W,
    y: rect.fy * ROOM_H,
    w: rect.fw * ROOM_W,
    h: rect.fh * ROOM_H,
  };
}

/**
 * The single source of truth for the Room layout. Nine stations placed as a
 * free fractional arrangement (Requirement 1.3). Each authored `rect` is the
 * exact Requirement 1.3 fraction; `tile` is derived via `rectToTile`
 * (fractions × Room size, top-left origin, no translation), and `pos` is the
 * tile center. The resulting world-px rects match the design's reference table:
 * tape {128.8, 324.8, 533.6, 556.8}, tapeStorage {92, 928, 570.4, 197.2},
 * printer {754.4, 34.8, 349.6, 336.4}, cpu {736, 440.8, 404.8, 174},
 * cardOutput {1177.6, 185.6, 220.8, 174}, stack {1472, 81.2, 220.8, 336.4},
 * reader {1214.4, 440.8, 404.8, 174}, keypunch {736, 638, 349.6, 382.8},
 * sorter {1214.4, 684.4, 404.8, 243.6}. No two tiles overlap and every tile
 * lies within the Room box (Requirements 1.11, 1.12).
 */
export const STATIONS: readonly StationDef[] = (
  [
    {
      id: 'tape',
      label: 'Tape drive',
      rect: { fx: 0.0272, fy: 0.2328, fw: 0.2065, fh: 0.4009 },
    },
    {
      id: 'tapeStorage',
      label: 'Tape storage',
      rect: { fx: 0.0489, fy: 0.0129, fw: 0.163, fh: 0.2069 },
    },
    {
      id: 'printer',
      label: 'Printer',
      rect: { fx: 0.4125, fy: 0.0129, fw: 0.1957, fh: 0.2586 },
    },
    {
      id: 'cpu',
      label: 'CPU',
      rect: { fx: 0.3935, fy: 0.3405, fw: 0.2337, fh: 0.3302 },
    },
    {
      id: 'cardOutput',
      label: 'Card output',
      rect: { fx: 0.837, fy: 0.3707, fw: 0.1467, fh: 0.2586 },
    },
    {
      id: 'stack',
      label: 'Card stack',
      rect: { fx: 0.4451, fy: 0.6724, fw: 0.1304, fh: 0.2845 },
    },
    {
      id: 'reader',
      label: 'Card reader',
      rect: { fx: 0.7772, fy: 0.0345, fw: 0.2228, fh: 0.2586 },
    },
    {
      id: 'keypunch',
      label: 'Keypunch',
      rect: { fx: 0.0326, fy: 0.6724, fw: 0.1957, fh: 0.2845 },
    },
    {
      id: 'sorter',
      label: 'Sorter',
      rect: { fx: 0.7826, fy: 0.6724, fw: 0.2174, fh: 0.2845 },
    },
  ] as const
).map((s) => {
  const tile = rectToTile(s.rect);
  return { ...s, tile, pos: tileCenter(tile) };
});

/**
 * CPU tile center in world px (used by the Focus_Mode zoom as the CPU's zoom
 * target). The CPU is a real `StationDef` in `STATIONS`; this is simply its
 * tile center, exposed for convenience.
 */
export const CPU_POS: { x: number; y: number } = (
  STATIONS.find((s) => s.id === 'cpu') ?? STATIONS[0]!
).pos;

/**
 * Axis-aligned bounding box of the station layout in world px, derived from
 * the station *tile rects*. Drives the Home_Scene viewBox so the whole scene
 * fits to the screen (Requirement 1.5).
 */
export interface LayoutExtent {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Compute the world-coordinate extent that spans every station tile rect: the
 * min of each tile's `x`/`y` and the max of each tile's `x + w`/`y + h`. For
 * the fractional nine-tile arrangement above this is
 * `{ minX: 92, maxX: 1692.8, minY: 34.8, maxY: 1125.2 }` (`minX`/`maxY` from
 * `tapeStorage`, `maxX` from `stack`, `minY` from `printer`).
 */
export function layoutExtent(
  stations: readonly StationDef[] = STATIONS,
): LayoutExtent {
  const tiles: readonly TileRect[] = stations.map((s) => s.tile);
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

/**
 * One connector in the data-flow graph: a directed or bidirectional link
 * between two existing stations (Requirement 15). `from`/`to` MUST both be ids
 * present in `STATIONS` (asserted by an example test), so the overlay never
 * dereferences a missing tile.
 */
export interface FlowArrow {
  /** Source station id (must be a real `StationId` in `STATIONS`). */
  from: StationId;
  /** Target station id (must be a real `StationId` in `STATIONS`). */
  to: StationId;
  /** When true the arrow is drawn double-headed (data moves both ways). */
  bidirectional: boolean;
  /** When true the arrow is drawn dotted (a secondary / optional path). */
  dotted: boolean;
  /**
   * Optional fixed route shape (default: straight, or one bend):
   * - 'aroundRight': under the machines and up the outside right edge.
   * - 'rightThenUp': out of the right side, then up into the bottom of `to`.
   * - 'downThenAcross': out of the bottom, across, then down into the top of `to`.
   * - 'columnGap': out of the top of `from`, up into the gap above the two
   *   columns, across to the midline between them, and into `to`'s left edge
   *   (phone layout: the keypunch→stack connector).
   */
  route?: 'aroundRight' | 'rightThenUp' | 'downThenAcross' | 'columnGap' | 'rightEdge';
}

/**
 * The data-flow connector graph (Requirements 15.1–15.10): how data moves
 * between the nine stations. Pure data — the thin grey connectors drawn as a
 * static always-visible layer are a component concern in `FlowArrows.tsx`;
 * only the pairs live here so the graph is testable without a DOM.
 */
export const FLOW_ARROWS: readonly FlowArrow[] = [
  { from: 'tape', to: 'cpu', bidirectional: true, dotted: false },
  { from: 'tape', to: 'tapeStorage', bidirectional: true, dotted: false },
  { from: 'cpu', to: 'printer', bidirectional: false, dotted: false },
  { from: 'cpu', to: 'reader', bidirectional: true, dotted: false, route: 'rightThenUp' },
  { from: 'cpu', to: 'cardOutput', bidirectional: false, dotted: false },
  { from: 'cardOutput', to: 'stack', bidirectional: false, dotted: false, route: 'downThenAcross' },
  { from: 'stack', to: 'reader', bidirectional: false, dotted: true, route: 'aroundRight' },
  { from: 'keypunch', to: 'stack', bidirectional: false, dotted: false },
  { from: 'stack', to: 'sorter', bidirectional: true, dotted: false },
];

/**
 * Every `FLOW_ARROWS` entry whose `from` or `to` equals `id`. Pure: no React or
 * DOM. Retained for incidental per-station affordances; arrows are drawn
 * statically and are always visible regardless of focus (Requirement 15.17).
 */
export function arrowsForStation(id: StationId): FlowArrow[] {
  return FLOW_ARROWS.filter((a) => a.from === id || a.to === id);
}

/**
 * The phone (portrait) Room layout: the same nine stations as `STATIONS`, placed
 * in a two-column arrangement that fits a tall, narrow viewport (Requirements
 * 1.1–1.4, 1.8). Left column top→bottom: `printer, cpu, tape, tapeStorage`;
 * right column top→bottom: `reader, cardOutput, stack, sorter`; `keypunch`
 * centered in the bottom row. Each authored `rect` is the exact design Data
 * Models fraction; `tile` is derived via the same `rectToTile` mapping as
 * `STATIONS` (fractions × Room size, top-left origin, no translation) and `pos`
 * is the tile center. `cpu` and `keypunch` are horizontally centered in the Room
 * (tile center x = 0.5 × ROOM_W; Requirements 1.5, 1.6): cpu 0.355 + 0.290/2 =
 * 0.5, keypunch 0.330 + 0.340/2 = 0.5.
 */
export const STATIONS_MOBILE: readonly StationDef[] = (
  [
    {
      id: 'printer',
      label: 'Printer',
      rect: { fx: 0.0054, fy: 0.0, fw: 0.2228, fh: 0.3026 },
    },
    {
      id: 'cpu',
      label: 'CPU',
      rect: { fx: 0.1304, fy: 0.3707, fw: 0.2283, fh: 0.3621 },
    },
    {
      id: 'tape',
      label: 'Tape drive',
      rect: { fx: 0.0054, fy: 0.7363, fw: 0.2228, fh: 0.3328 },
    },
    {
      id: 'tapeStorage',
      label: 'Tape storage',
      rect: { fx: 0.0054, fy: 1.1095, fw: 0.2228, fh: 0.232 },
    },
    {
      id: 'reader',
      label: 'Card reader',
      rect: { fx: 0.2609, fy: 0.0303, fw: 0.2228, fh: 0.2622 },
    },
    {
      id: 'cardOutput',
      label: 'Card output',
      rect: { fx: 0.2609, fy: 0.7766, fw: 0.2228, fh: 0.2522 },
    },
    {
      id: 'stack',
      label: 'Card stack',
      rect: { fx: 0.2609, fy: 1.0792, fw: 0.2228, fh: 0.3026 },
    },
    {
      id: 'sorter',
      label: 'Sorter',
      rect: { fx: 0.2609, fy: 1.4322, fw: 0.2228, fh: 0.2925 },
    },
    {
      id: 'keypunch',
      label: 'Keypunch',
      rect: { fx: 0.0054, fy: 1.4121, fw: 0.2228, fh: 0.3228 },
    },
  ] as const
).map((s) => {
  const tile = rectToTile(s.rect);
  return { ...s, tile, pos: tileCenter(tile) };
});

/**
 * Per-connector route overrides for the phone layout. Connectivity, direction
 * and dotted styling stay as FLOW_ARROWS; only the drawn route shape changes.
 */
export const FLOW_ARROWS_MOBILE: readonly FlowArrow[] = FLOW_ARROWS.map((a) => {
  if (a.from === 'keypunch' && a.to === 'stack') return { ...a, route: 'columnGap' };
  if (a.from === 'cardOutput' && a.to === 'stack') return { ...a, route: undefined };
  // Phone: the dotted stack ⇢ reader runs up the outside right edge.
  if (a.from === 'stack' && a.to === 'reader') return { ...a, route: 'rightEdge' };
  // On phones the CPU sits between the columns, so CPU ↔ reader is straight.
  if (a.from === 'cpu' && a.to === 'reader') return { ...a, route: undefined };
  return a;
});
