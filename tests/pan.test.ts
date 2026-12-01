/**
 * tests/pan.test.ts
 * Property-based tests for src/lib/pan.ts
 * Feature: punchline-room
 *
 * Covers design Correctness Properties 8 and 9:
 *  - Property 8: clampOffset keeps the offset within bounds plus the elastic range.
 *  - Property 9: clampOffset is idempotent at rest and nearestInBounds is a projection.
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
