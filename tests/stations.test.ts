/**
 * tests/stations.test.ts
 * Unit + property tests for the fractional nine-tile layout and the data-flow
 * arrow graph in src/lib/stations.ts.
 * Feature: punchline-room
 *
 * These assert the shipped layout math and the FLOW_ARROWS graph:
 *  - no two of the nine tile rects overlap (all pairs);
 *  - every station's authored fractional rect lies within the Room box (0..1)
 *    and its world tile lies within layoutExtent;
 *  - the derived world rects + layoutExtent match the design constants
 *    (natural top-left Room space, spot-checked tile rects, extent);
 *  - every FLOW_ARROWS entry references two existing station ids, the graph has
 *    the nine expected edges with exactly one dotted (stack->reader), and
 *    arrowsForStation returns every arrow touching an id.
 */

import { describe, it, expect } from 'vitest';
import {
  STATIONS,
  CPU_POS,
  ROOM_W,
  ROOM_H,
  layoutExtent,
  FLOW_ARROWS,
  arrowsForStation,
  type TileRect,
  type StationId,
} from '../src/lib/stations.js';

/** The nine station world tile rects. */
const TILES: readonly TileRect[] = STATIONS.map((s) => s.tile);

/** True iff two axis-aligned rects overlap with positive area (edges touching do not count). */
function rectsOverlap(a: TileRect, b: TileRect): boolean {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

// ── (a) No two of the nine tile rects overlap ────────────────────────────────

describe('fractional layout: no two of the nine tiles overlap', () => {
  it('has a positive-area overlap of false for every pair', () => {
    expect(STATIONS).toHaveLength(9);
    for (let i = 0; i < TILES.length; i++) {
      for (let j = i + 1; j < TILES.length; j++) {
        const a = TILES[i]!;
        const b = TILES[j]!;
        expect(rectsOverlap(a, b)).toBe(false);
      }
    }
  });
});

// ── (b) Every station is within the Room bounds ──────────────────────────────

describe('fractional layout: every station is within the Room box', () => {
  it('has each authored fractional rect within 0..1 on both axes', () => {
    for (const s of STATIONS) {
      expect(s.rect.fx).toBeGreaterThanOrEqual(0);
      expect(s.rect.fy).toBeGreaterThanOrEqual(0);
      expect(s.rect.fx + s.rect.fw).toBeLessThanOrEqual(1 + 1e-9);
      expect(s.rect.fy + s.rect.fh).toBeLessThanOrEqual(1 + 1e-9);
      // Sizes are strictly positive.
      expect(s.rect.fw).toBeGreaterThan(0);
      expect(s.rect.fh).toBeGreaterThan(0);
    }
  });

  it('has each world tile within layoutExtent', () => {
    const extent = layoutExtent(STATIONS);
    const eps = 1e-6;
    for (const t of TILES) {
      expect(t.x).toBeGreaterThanOrEqual(extent.minX - eps);
      expect(t.y).toBeGreaterThanOrEqual(extent.minY - eps);
      expect(t.x + t.w).toBeLessThanOrEqual(extent.maxX + eps);
      expect(t.y + t.h).toBeLessThanOrEqual(extent.maxY + eps);
    }
  });

  // Property form: every station rect stays inside the Room box. A fixed
  // nine-element layout is a finite set, so this iterates the real data rather
  // than generating input (there is no free input), but keeps the universal
  // framing for the invariant.
  it('(property) every rect maps to a tile inside [0..ROOM_W] x [0..ROOM_H]', () => {
    for (const s of STATIONS) {
      const rawX = s.rect.fx * ROOM_W;
      const rawY = s.rect.fy * ROOM_H;
      expect(rawX).toBeGreaterThanOrEqual(0);
      expect(rawY).toBeGreaterThanOrEqual(0);
      expect(rawX + s.rect.fw * ROOM_W).toBeLessThanOrEqual(ROOM_W + 1e-6);
      expect(rawY + s.rect.fh * ROOM_H).toBeLessThanOrEqual(ROOM_H + 1e-6);
    }
  });
});

// ── (c) Derived world rects + layoutExtent match the design constants ─────────

describe('fractional layout: derived rects match the design constants', () => {
  /** Assert two numbers are equal within a +/-1 px rounding tolerance. */
  const closeTo = (actual: number, expected: number, tol = 1): void => {
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
  };

  it('layoutExtent equals { minX: 276, maxX: 1692.8, minY: 34.8, maxY: 1125.2 }', () => {
    const extent = layoutExtent(STATIONS);
    closeTo(extent.minX, 276);
    closeTo(extent.maxX, 1692.8);
    closeTo(extent.minY, 34.8);
    closeTo(extent.maxY, 1125.2);
  });

  it('exposes CPU_POS as the CPU tile center', () => {
    const cpu = STATIONS.find((s) => s.id === 'cpu');
    expect(cpu).toBeDefined();
    // CPU_POS is the CPU tile center.
    expect(CPU_POS).toEqual(cpu!.pos);
  });

  it('derives each pos as the tile center', () => {
    for (const s of STATIONS) {
      expect(s.pos.x).toBeCloseTo(s.tile.x + s.tile.w / 2, 6);
      expect(s.pos.y).toBeCloseTo(s.tile.y + s.tile.h / 2, 6);
    }
  });

  it('spot-checks representative world tiles against the design table', () => {
    const tileById = (id: StationId): TileRect => {
      const s = STATIONS.find((st) => st.id === id);
      expect(s).toBeDefined();
      return s!.tile;
    };

    // tape: fx .16, fy .28, fw .23, fh .48 → x/y/w/h = fraction × Room size.
    const tape = tileById('tape');
    closeTo(tape.x, 0.16 * ROOM_W); // 294.4
    closeTo(tape.y, 0.28 * ROOM_H); // 324.8
    closeTo(tape.w, 0.23 * ROOM_W); // 423.2
    closeTo(tape.h, 0.48 * ROOM_H); // 556.8

    // stack: fx .8, fy .07, fw .12, fh .29.
    const stack = tileById('stack');
    closeTo(stack.x, 0.8 * ROOM_W); // 1472
    closeTo(stack.y, 0.07 * ROOM_H); // 81.2
    closeTo(stack.w, 0.12 * ROOM_W); // 220.8
    closeTo(stack.h, 0.29 * ROOM_H); // 336.4

    // sorter: fx .66, fy .56, fw .22, fh .21.
    const sorter = tileById('sorter');
    closeTo(sorter.x, 0.66 * ROOM_W); // 1214.4
    closeTo(sorter.y, 0.56 * ROOM_H); // 649.6
    closeTo(sorter.w, 0.22 * ROOM_W); // 404.8
    closeTo(sorter.h, 0.21 * ROOM_H); // 243.6
  });
});

// ── (d) Arrow graph references real stations ─────────────────────────────────

describe('data-flow arrow graph: FLOW_ARROWS references real stations', () => {
  const ids = new Set<StationId>(STATIONS.map((s) => s.id));

  it('references two existing station ids in every entry', () => {
    for (const a of FLOW_ARROWS) {
      expect(ids.has(a.from)).toBe(true);
      expect(ids.has(a.to)).toBe(true);
      // No self-loops.
      expect(a.from).not.toBe(a.to);
    }
  });

  it('has nine arrows with exactly one dotted (stack -> reader)', () => {
    expect(FLOW_ARROWS).toHaveLength(9);
    const dotted = FLOW_ARROWS.filter((a) => a.dotted);
    expect(dotted).toHaveLength(1);
    expect(dotted[0]!.from).toBe('stack');
    expect(dotted[0]!.to).toBe('reader');
  });

  it('arrowsForStation returns exactly the arrows touching the id', () => {
    for (const id of ids) {
      const expected = FLOW_ARROWS.filter((a) => a.from === id || a.to === id);
      expect(arrowsForStation(id)).toEqual(expected);
    }
  });

  it('reports every arrow touching the reader (cpu, cardOutput, stack, sorter)', () => {
    const touching = arrowsForStation('reader');
    const partners = new Set<StationId>();
    for (const a of touching) {
      partners.add(a.from === 'reader' ? a.to : a.from);
    }
    expect(partners).toEqual(new Set<StationId>(['cpu', 'cardOutput', 'stack', 'sorter']));
  });
});
