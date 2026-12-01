/**
 * tests/pan.test.ts
 * Property-based tests for src/lib/pan.ts
 * Feature: punchline-room
 *
 * Covers design Correctness Properties 8–11:
 *  - Property 8: clampOffset keeps the offset within bounds plus the elastic range.
 *  - Property 9: clampOffset is idempotent at rest and nearestInBounds is a projection.
 *  - Property 10: snapTarget always lands on a station-or-home within the room bounds.
 *  - Property 11: fitScale fits the layout extent within the viewport (scale <= maxScale).
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  clampOffset,
  isWithinBounds,
  nearestInBounds,
  type Offset,
  type PanBounds,
} from '../src/lib/pan.js';

// ── Arbitraries ──────────────────────────────────────────────────────────────

/** Finite numbers in a sensible pan range (no NaN / Infinity). */
const finite = (): fc.Arbitrary<number> =>
  fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true });

const offsetArb: fc.Arbitrary<Offset> = fc.record({ x: finite(), y: finite() });

/** Bounds with min <= max on each axis (may be zero-size when min === max). */
const boundsArb: fc.Arbitrary<PanBounds> = fc
  .record({ a: finite(), b: finite(), c: finite(), d: finite() })
  .map(({ a, b, c, d }) => ({
    minX: Math.min(a, b),
    maxX: Math.max(a, b),
    minY: Math.min(c, d),
    maxY: Math.max(c, d),
  }));

/** Non-negative elastic limit, including 0. */
const elasticArb: fc.Arbitrary<number> = fc.double({
  min: 0,
  max: 1e6,
  noNaN: true,
  noDefaultInfinity: true,
});

const RUNS = 200;

// ── Property 8 ────────────────────────────────────────────────────────────────

describe('Property 8: pan clamp keeps the offset within bounds plus elastic range', () => {
  // Feature: punchline-room, Property 8
  // Validates: Requirements 1.8, 1.9, 1.11
  it('never exceeds a bound by more than `elastic` on any axis', () => {
    fc.assert(
      fc.property(offsetArb, boundsArb, elasticArb, (o, b, elastic) => {
        const r = clampOffset(o, b, elastic);

        // The result is finite on both axes.
        expect(Number.isFinite(r.x)).toBe(true);
        expect(Number.isFinite(r.y)).toBe(true);

        // Overflow past either edge is bounded by `elastic` on each axis.
        // (rubberBandAxis approaches but never reaches `elastic`, so <= is safe.)
        const overX = Math.max(0, b.minX - r.x, r.x - b.maxX);
        const overY = Math.max(0, b.minY - r.y, r.y - b.maxY);
        expect(overX).toBeLessThanOrEqual(elastic + 1e-9);
        expect(overY).toBeLessThanOrEqual(elastic + 1e-9);
      }),
      { numRuns: RUNS }
    );
  });

  // Feature: punchline-room, Property 8
  // Validates: Requirements 1.8, 1.9, 1.11
  it('lands strictly within the hard bounds when elastic = 0', () => {
    fc.assert(
      fc.property(offsetArb, boundsArb, (o, b) => {
        const r = clampOffset(o, b, 0);
        expect(isWithinBounds(r, b)).toBe(true);
      }),
      { numRuns: RUNS }
    );
  });
});

// ── Property 9 ────────────────────────────────────────────────────────────────

describe('Property 9: clamp is idempotent at rest and nearestInBounds is a projection', () => {
  // An offset guaranteed to sit within the given bounds.
  //
  // We interpolate per axis to cover interior and edge points, then project the
  // candidate through `nearestInBounds` so the point is provably in-bounds for
  // the exact values used. Raw float interpolation can land a hair outside
  // [minX, maxX] near tx = 0 or 1 with large bounds, which would break the
  // in-bounds precondition; the projection removes that flakiness while keeping
  // full interior + edge coverage.
  const inBoundsPair: fc.Arbitrary<{ o: Offset; b: PanBounds }> = fc
    .record({
      b: boundsArb,
      tx: fc.double({ min: 0, max: 1, noNaN: true }),
      ty: fc.double({ min: 0, max: 1, noNaN: true }),
    })
    .map(({ b, tx, ty }) => {
      const candidate: Offset = {
        x: b.minX + (b.maxX - b.minX) * tx,
        y: b.minY + (b.maxY - b.minY) * ty,
      };
      return { b, o: nearestInBounds(candidate, b) };
    });

  // Feature: punchline-room, Property 9
  // Validates: Requirements 1.8, 1.10, 1.11
  it('clampOffset returns an in-bounds offset unchanged for any elastic', () => {
    fc.assert(
      fc.property(inBoundsPair, elasticArb, ({ o, b }, elastic) => {
        expect(isWithinBounds(o, b)).toBe(true);
        const r = clampOffset(o, b, elastic);
        expect(r.x).toBe(o.x);
        expect(r.y).toBe(o.y);
      }),
      { numRuns: RUNS }
    );
  });

  // Feature: punchline-room, Property 9
  // Validates: Requirements 1.8, 1.10, 1.11
  it('nearestInBounds is always in-bounds and is identity on in-bounds offsets', () => {
    fc.assert(
      fc.property(offsetArb, boundsArb, (o, b) => {
        const r = nearestInBounds(o, b);
        // Projection: the result is always within bounds.
        expect(isWithinBounds(r, b)).toBe(true);
        // Idempotent / projection: re-projecting changes nothing.
        const r2 = nearestInBounds(r, b);
        expect(r2).toEqual(r);
        // Identity when the input was already in-bounds.
        if (isWithinBounds(o, b)) {
          expect(r.x).toBe(o.x);
          expect(r.y).toBe(o.y);
        }
      }),
      { numRuns: RUNS }
    );
  });

  // Feature: punchline-room, Property 9
  // Validates: Requirements 1.8, 1.10, 1.11
  it('handles zero-size bounds and exactly-on-edge offsets', () => {
    // Zero-size bounds: only the single point (5, -3) is in-bounds.
    const zero: PanBounds = { minX: 5, maxX: 5, minY: -3, maxY: -3 };
    const point: Offset = { x: 5, y: -3 };
    expect(isWithinBounds(point, zero)).toBe(true);
    expect(clampOffset(point, zero, 10)).toEqual(point);
    expect(clampOffset(point, zero, 0)).toEqual(point);
    expect(nearestInBounds(point, zero)).toEqual(point);
    // Any other offset collapses to the single point under a hard clamp.
    expect(nearestInBounds({ x: 100, y: 100 }, zero)).toEqual(point);
    expect(isWithinBounds(nearestInBounds({ x: 100, y: 100 }, zero), zero)).toBe(true);

    // Exactly-on-edge offsets count as in-bounds (inclusive bounds) and are unchanged.
    const b: PanBounds = { minX: -10, maxX: 10, minY: -20, maxY: 20 };
    const corners: Offset[] = [
      { x: -10, y: -20 },
      { x: 10, y: -20 },
      { x: -10, y: 20 },
      { x: 10, y: 20 },
      { x: 0, y: 20 },
      { x: -10, y: 0 },
    ];
    for (const c of corners) {
      expect(isWithinBounds(c, b)).toBe(true);
      expect(clampOffset(c, b, 50)).toEqual(c);
      expect(clampOffset(c, b, 0)).toEqual(c);
      expect(nearestInBounds(c, b)).toEqual(c);
    }
  });
});

// ── Property 10 ───────────────────────────────────────────────────────────────

import {
  boundsAt,
  fitScale,
  snapTarget,
  type Viewport,
} from '../src/lib/pan.js';
import {
  STATIONS,
  TITLE_POS,
  layoutExtent,
  type StationDef,
  type StationId,
} from '../src/lib/stations.js';

/** A positive, finite viewport size on both axes. */
const viewportArb: fc.Arbitrary<Viewport> = fc.record({
  width: fc.double({ min: 1, max: 1e4, noNaN: true, noDefaultInfinity: true }),
  height: fc.double({ min: 1, max: 1e4, noNaN: true, noDefaultInfinity: true }),
});

/** A positive, finite scale in a sensible zoom range. */
const scaleArb: fc.Arbitrary<number> = fc.double({
  min: 0.05,
  max: 4,
  noNaN: true,
  noDefaultInfinity: true,
});

/**
 * A finite tile rect with positive width/height and finite top-left corner.
 * `layoutExtent` reads each station's `tile` (min of x/y, max of x+w / y+h), so
 * synthetic stations must carry a real rect; the station's `pos` is derived as
 * the tile center to match the `stations.ts` invariant.
 */
const tileArb: fc.Arbitrary<{ x: number; y: number; w: number; h: number }> =
  fc.record({
    x: fc.double({ min: -5000, max: 5000, noNaN: true, noDefaultInfinity: true }),
    y: fc.double({ min: -5000, max: 5000, noNaN: true, noDefaultInfinity: true }),
    w: fc.double({ min: 1, max: 2000, noNaN: true, noDefaultInfinity: true }),
    h: fc.double({ min: 1, max: 2000, noNaN: true, noDefaultInfinity: true }),
  });

const STATION_IDS: readonly StationId[] = [
  'keypunch',
  'reader',
  'stack',
  'tape',
  'printer',
  'sorter',
];

/**
 * A non-empty set of stations with distinct ids. Either the real STATIONS
 * layout or a small arbitrary set drawn from the valid StationId union, so the
 * property exercises both the shipped layout and off-nominal placements.
 */
const stationsArb: fc.Arbitrary<readonly StationDef[]> = fc.oneof(
  fc.constant(STATIONS),
  fc
    .uniqueArray(fc.constantFrom(...STATION_IDS), { minLength: 1, maxLength: 6 })
    .chain((ids) =>
      fc.tuple(...ids.map(() => tileArb)).map((tiles) =>
        ids.map((id, i): StationDef => {
          const tile = tiles[i]!;
          return {
            id,
            label: id,
            dir: 'right',
            tile,
            // pos is the tile center, matching the stations.ts invariant.
            pos: { x: tile.x + tile.w / 2, y: tile.y + tile.h / 2 },
          };
        }),
      ),
    ),
);

describe('Property 10: snap always lands on a station-or-home within bounds', () => {
  // Feature: punchline-room, Property 10
  // Validates: Requirements 1.12, 1.15, 1.16
  it('returns a valid focus (station id or home) and an in-bounds offset at the target scale', () => {
    fc.assert(
      fc.property(
        offsetArb,
        scaleArb,
        stationsArb,
        scaleArb, // homeScale
        scaleArb, // focusScale
        fc.double({ min: 0, max: 5000, noNaN: true, noDefaultInfinity: true }), // homeThreshold
        viewportArb,
        (offset, scale, stations, homeScale, focusScale, homeThreshold, viewport) => {
          const extent = layoutExtent(stations);
          const result = snapTarget({
            offset,
            scale,
            stations,
            titlePos: TITLE_POS,
            extent,
            viewport,
            homeScale,
            focusScale,
            homeThreshold,
          });

          const validIds = new Set(stations.map((s) => s.id));

          // focusedId is either home (null) or one of the provided stations.
          if (result.focusedId === null) {
            expect(result.scale).toBe(homeScale);
          } else {
            expect(validIds.has(result.focusedId)).toBe(true);
            expect(result.scale).toBe(focusScale);
          }

          // The returned offset lies within the room bounds at the returned scale.
          const bounds = boundsAt(extent, result.scale);
          expect(isWithinBounds(result.offset, bounds)).toBe(true);

          // The offset is finite on both axes.
          expect(Number.isFinite(result.offset.x)).toBe(true);
          expect(Number.isFinite(result.offset.y)).toBe(true);
        },
      ),
      { numRuns: RUNS },
    );
  });
});

// ── Property 11 ───────────────────────────────────────────────────────────────

describe('Property 11: fitScale fits the padded extent within the viewport and is <= maxScale', () => {
  /** A layout extent with minX <= maxX and minY <= maxY (may be zero-size). */
  const extentArb = fc
    .record({ a: finite(), b: finite(), c: finite(), d: finite() })
    .map(({ a, b, c, d }) => ({
      minX: Math.min(a, b),
      maxX: Math.max(a, b),
      minY: Math.min(c, d),
      maxY: Math.max(c, d),
    }));

  const marginArb: fc.Arbitrary<number> = fc.double({
    min: 0,
    max: 1e4,
    noNaN: true,
    noDefaultInfinity: true,
  });

  const maxScaleArb: fc.Arbitrary<number> = fc.double({
    min: 1e-3,
    max: 8,
    noNaN: true,
    noDefaultInfinity: true,
  });

  // Feature: punchline-room, Property 11
  // Validates: Requirements 1.5
  it('returns a positive scale <= maxScale whose padded extent fits the viewport', () => {
    fc.assert(
      fc.property(
        extentArb,
        viewportArb,
        marginArb,
        maxScaleArb,
        (extent, viewport, margin, maxScale) => {
          const scale = fitScale(extent, viewport, margin, maxScale);

          // Positive, finite, and never zoomed past maxScale.
          expect(Number.isFinite(scale)).toBe(true);
          expect(scale).toBeGreaterThan(0);
          expect(scale).toBeLessThanOrEqual(maxScale + 1e-9);

          // Reconstruct the padded world size exactly as fitScale does.
          const worldWidth = extent.maxX - extent.minX + 2 * margin;
          const worldHeight = extent.maxY - extent.minY + 2 * margin;

          // Relative epsilon tolerant of large world coordinates.
          const eps = (v: number) => 1e-6 * (1 + Math.abs(v));

          // A padded axis only constrains the fit when its size is positive
          // (fitScale skips a non-positive denominator); then the scaled size
          // must fit within that viewport dimension.
          if (worldWidth > 0) {
            expect(worldWidth * scale).toBeLessThanOrEqual(
              viewport.width + eps(viewport.width),
            );
          }
          if (worldHeight > 0) {
            expect(worldHeight * scale).toBeLessThanOrEqual(
              viewport.height + eps(viewport.height),
            );
          }

          // Binding-axis equality: when the result is below maxScale, the scale
          // was set by a fitting axis, so that axis is filled exactly.
          if (scale < maxScale - 1e-9) {
            const fitsWidth =
              worldWidth > 0 &&
              Math.abs(worldWidth * scale - viewport.width) <= eps(viewport.width);
            const fitsHeight =
              worldHeight > 0 &&
              Math.abs(worldHeight * scale - viewport.height) <=
                eps(viewport.height);
            expect(fitsWidth || fitsHeight).toBe(true);
          }
        },
      ),
      { numRuns: RUNS },
    );
  });
});
