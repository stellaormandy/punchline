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

// ---------------------------------------------------------------------------
// Scale-aware bounds, fit-to-viewport scale, and magnetic snap selection.
//
// The Room's world element is translated AND scaled (CSS
// `translate3d(x, y, 0) scale(s)`). Because scale now varies between the
// Home_View and a focused station, the pan math below is parameterised by the
// active scale. These helpers stay pure (no React, no DOM) so the snap and fit
// geometry can be property-tested without a browser (design Properties 10 & 11).
// ---------------------------------------------------------------------------

import type { LayoutExtent, StationDef, StationId } from './stations.js';

/** A viewport size in screen px. */
export interface Viewport {
  width: number;
  height: number;
}

/**
 * A settled view: where to translate, at what scale, and which station (if any)
 * is focused. A `null` focus means the Home_View (centered on the title).
 */
export interface ViewTarget {
  offset: Offset;
  scale: number;
  focusedId: StationId | null;
}

/**
 * Pan bounds for a given scale: the negated, scaled layout extent.
 *
 * Centering a world position `p` under scale `s` at the viewport center needs
 * `offset = -p * s`, so the reachable offset range is the layout extent negated
 * and scaled by `s`. Computing bounds here (rather than once at scale 1) keeps
 * the clamp and snap correct as the view zooms between the home and focus
 * scales, so the view can never pan into empty space beyond the outermost
 * stations at whatever scale it is currently at (Requirement 1.13).
 */
export function boundsAt(extent: LayoutExtent, scale: number): PanBounds {
  return {
    minX: -extent.maxX * scale,
    maxX: -extent.minX * scale,
    minY: -extent.maxY * scale,
    maxY: -extent.minY * scale,
  };
}

/**
 * Scale at which the room's bounding box fits inside `viewport`.
 *
 * The box is the `extent` grown by `margin` px of world-space breathing room on
 * each side (a station half-size, so the outermost machines are not clipped at
 * the viewport edges). The returned scale is the largest value, capped at
 * `maxScale` (default 1, so the Home_View never zooms in past 1:1), for which
 * the padded world size fits within the viewport on both axes:
 *
 *   scale = min(maxScale, width / (worldWidth + 2*margin), height / (worldHeight + 2*margin))
 *
 * Pure geometry. Always returns a positive, finite scale: degenerate inputs
 * (zero/negative padded size, non-positive viewport) fall back to `maxScale`,
 * and the result is floored at a small positive epsilon so callers never get a
 * zero or negative scale.
 */
export function fitScale(
  extent: LayoutExtent,
  viewport: Viewport,
  margin: number,
  maxScale = 1,
): number {
  const worldWidth = extent.maxX - extent.minX + 2 * margin;
  const worldHeight = extent.maxY - extent.minY + 2 * margin;

  const candidates = [maxScale];
  if (worldWidth > 0 && viewport.width > 0) {
    candidates.push(viewport.width / worldWidth);
  }
  if (worldHeight > 0 && viewport.height > 0) {
    candidates.push(viewport.height / worldHeight);
  }

  const scale = Math.min(...candidates);
  // Guard against a non-finite or non-positive result from degenerate inputs.
  return Number.isFinite(scale) && scale > 0 ? scale : Math.max(maxScale, 1e-6);
}

/**
 * Choose the settled view when a drag ends: a magnetic snap.
 *
 * Derives the current view-center (the world point under the viewport center)
 * from `offset` and `scale`, then maps it to the nearest attractor:
 *  - If the title/home is within `homeThreshold` world px of the view-center,
 *    or no station is nearer than the title, returns the Home_View: the offset
 *    that centers `titlePos` at `homeScale`, with `focusedId = null`.
 *  - Otherwise returns the nearest station centered at `focusScale`, with that
 *    station's id as `focusedId`.
 *
 * The world-center is `(-offset) / scale`: inverting `offset = -center * scale`.
 * The returned offset is always produced through `boundsAt(extent, scale)` +
 * `nearestInBounds`, so it is guaranteed to lie within the room bounds for the
 * returned scale (station/title centering offsets are the bound extremes, so
 * this is a no-op in the normal case and a safety clamp otherwise).
 *
 * Pure and deterministic: no DOM, no animation, no time or randomness.
 */
export function snapTarget(args: {
  offset: Offset;
  scale: number;
  stations: readonly StationDef[];
  titlePos: Offset;
  extent: LayoutExtent;
  viewport: Viewport;
  homeScale: number;
  focusScale: number;
  homeThreshold: number;
}): ViewTarget {
  const {
    offset,
    scale,
    stations,
    titlePos,
    extent,
    homeScale,
    focusScale,
    homeThreshold,
  } = args;

  // World point currently under the viewport center: invert offset = -p * scale.
  const safeScale = scale !== 0 ? scale : 1;
  const centerX = -offset.x / safeScale;
  const centerY = -offset.y / safeScale;

  const distToTitle = Math.hypot(centerX - titlePos.x, centerY - titlePos.y);

  // Nearest station to the current view-center (deterministic: first station
  // wins ties because the comparison is strict `<`).
  let nearest: StationDef | null = null;
  let nearestDist = Infinity;
  for (const station of stations) {
    const d = Math.hypot(centerX - station.pos.x, centerY - station.pos.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = station;
    }
  }

  // Snap to Home when the title is the closest attractor, or the view-center is
  // within the home threshold of the title.
  const snapHome =
    nearest === null ||
    distToTitle <= homeThreshold ||
    distToTitle <= nearestDist;

  if (snapHome) {
    const homeBounds = boundsAt(extent, homeScale);
    const homeOffset = nearestInBounds(
      { x: -titlePos.x * homeScale, y: -titlePos.y * homeScale },
      homeBounds,
    );
    return { offset: homeOffset, scale: homeScale, focusedId: null };
  }

  // `snapHome` is true whenever `nearest` is null, so reaching here guarantees
  // a station; this check only narrows the type for TypeScript.
  const station = nearest;
  if (station === null) {
    const homeBounds = boundsAt(extent, homeScale);
    const homeOffset = nearestInBounds(
      { x: -titlePos.x * homeScale, y: -titlePos.y * homeScale },
      homeBounds,
    );
    return { offset: homeOffset, scale: homeScale, focusedId: null };
  }

  const focusBounds = boundsAt(extent, focusScale);
  const focusOffset = nearestInBounds(
    { x: -station.pos.x * focusScale, y: -station.pos.y * focusScale },
    focusBounds,
  );
  return { offset: focusOffset, scale: focusScale, focusedId: station.id };
}
