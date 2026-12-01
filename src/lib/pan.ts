/**
 * pan.ts — pure pan-offset math for the Room canvas.
 *
 * The Room translates an inner "world" element by an {@link Offset}. These
 * helpers keep that offset inside the pannable {@link PanBounds}, with an
 * optional rubber-band overflow for the elastic drag feel. All functions are
 * pure: no React, no DOM. The rubber-band and clamp behaviour is property-
 * tested (see design Properties 8 & 9) so it can be verified without a browser.
 */

/** A pan translation applied to the world element, in world px. */
export interface Offset {
  x: number;
  y: number;
}

/** Inclusive min/max the offset may take to keep the world in view. */
export interface PanBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Apply a diminishing-returns (rubber-band) curve to a single axis value.
 *
 * `lo`/`hi` are the hard bounds for the axis. When `value` is inside
 * `[lo, hi]` it is returned unchanged. When it overshoots an edge, the
 * overflow past that edge is mapped through `elastic * d / (d + elastic)`,
 * where `d` is the raw overflow distance. That curve is 0 at `d = 0`, grows
 * monotonically, and approaches but never reaches `elastic`, so the returned
 * value never exceeds the edge by more than `elastic`. An `elastic` of 0
 * collapses to a hard clamp.
 */
function rubberBandAxis(value: number, lo: number, hi: number, elastic: number): number {
  if (value < lo) {
    const overflow = lo - value;
    return lo - (elastic * overflow) / (overflow + elastic);
  }
  if (value > hi) {
    const overflow = value - hi;
    return hi + (elastic * overflow) / (overflow + elastic);
  }
  return value;
}

/**
 * Clamp an offset to bounds, allowing up to `elastic` px of rubber-band
 * overflow past each edge via a diminishing-returns curve.
 *
 * `elastic = 0` (or any non-positive value) produces a hard clamp, used for
 * the reduced-motion snap and spring-back target. A positive `elastic` is used
 * during an active drag so the world can be pulled slightly past its edges with
 * diminishing travel, never more than `elastic` px beyond any bound.
 */
export function clampOffset(o: Offset, b: PanBounds, elastic: number): Offset {
  if (!(elastic > 0)) {
    return nearestInBounds(o, b);
  }
  return {
    x: rubberBandAxis(o.x, b.minX, b.maxX, elastic),
    y: rubberBandAxis(o.y, b.minY, b.maxY, elastic),
  };
}

/** True iff the offset is within bounds on both axes (no overflow). */
export function isWithinBounds(o: Offset, b: PanBounds): boolean {
  return o.x >= b.minX && o.x <= b.maxX && o.y >= b.minY && o.y <= b.maxY;
}

/**
 * Nearest in-bounds offset: a hard clamp with no elastic overflow. This is the
 * spring-back / snap target when a drag is released out of bounds.
 */
export function nearestInBounds(o: Offset, b: PanBounds): Offset {
  return {
    x: Math.min(Math.max(o.x, b.minX), b.maxX),
    y: Math.min(Math.max(o.y, b.minY), b.maxY),
  };
}
