/**
 * tests/stations.test.ts
 * Unit tests for the concrete bento layout in src/lib/stations.ts.
 * Feature: punchline-room
 *
 * These assert the shipped layout math (tile rects + title tile):
 *  - layoutExtent spans the tile rects to {minX:-920, maxX:920, minY:-660, maxY:660}.
 *  - every station's `pos` is its tile's center.
 *  - the 7 tiles (6 stations + TITLE_TILE) tile the plane with GAP = 40:
 *    no two tiles overlap, their union bounding box equals layoutExtent, and
 *    the minimal positive gap between column-adjacent / row-adjacent tiles is 40.
 */

import { describe, it, expect } from 'vitest';
import {
  STATIONS,
  TITLE_TILE,
  layoutExtent,
  type TileRect,
} from '../src/lib/stations.js';

/** The uniform gap between adjacent bento tiles (design: GAP = 40 world px). */
const GAP = 40;

/** Every tile in the bento grid: the 6 station tiles plus the center title. */
const ALL_TILES: readonly TileRect[] = [TITLE_TILE, ...STATIONS.map((s) => s.tile)];

/** True iff two axis-aligned rects overlap with positive area (touching edges do not count). */
function rectsOverlap(a: TileRect, b: TileRect): boolean {
  const aRight = a.x + a.w;
  const aBottom = a.y + a.h;
  const bRight = b.x + b.w;
  const bBottom = b.y + b.h;
  return a.x < bRight && b.x < aRight && a.y < bBottom && b.y < aBottom;
}

/** True iff two rects' x-ranges overlap (they share part of a column). */
function overlapX(a: TileRect, b: TileRect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w;
}

/** True iff two rects' y-ranges overlap (they share part of a row). */
function overlapY(a: TileRect, b: TileRect): boolean {
  return a.y < b.y + b.h && b.y < a.y + a.h;
}

describe('bento layout: layoutExtent spans the tile rects', () => {
  it('matches the design bounding box exactly', () => {
    expect(layoutExtent(STATIONS)).toEqual({
      minX: -920,
      maxX: 920,
      minY: -660,
      maxY: 660,
    });
  });
});

describe('bento layout: each station pos is its tile center', () => {
  it('derives pos as (x + w/2, y + h/2) for every station', () => {
    for (const s of STATIONS) {
      expect(s.pos).toEqual({
        x: s.tile.x + s.tile.w / 2,
        y: s.tile.y + s.tile.h / 2,
      });
    }
  });
});

describe('bento layout: tiles tile the plane with GAP = 40 and no overlaps', () => {
  it('has no two tiles overlapping', () => {
    for (let i = 0; i < ALL_TILES.length; i++) {
      for (let j = i + 1; j < ALL_TILES.length; j++) {
        expect(rectsOverlap(ALL_TILES[i]!, ALL_TILES[j]!)).toBe(false);
      }
    }
  });

  it('has a union bounding box equal to layoutExtent', () => {
    const minX = Math.min(...ALL_TILES.map((t) => t.x));
    const maxX = Math.max(...ALL_TILES.map((t) => t.x + t.w));
    const minY = Math.min(...ALL_TILES.map((t) => t.y));
    const maxY = Math.max(...ALL_TILES.map((t) => t.y + t.h));
    expect({ minX, maxX, minY, maxY }).toEqual(layoutExtent(STATIONS));
  });

  it('separates column-adjacent tiles (shared row band) by a minimal gap of 40px', () => {
    // Among pairs that share a row band (y-ranges overlap) and sit side by side
    // (no x-overlap), the smallest horizontal gap is the uniform GAP. Pairs with
    // another tile between them (e.g. left column vs. right column) have a larger
    // gap, so only the minimum pins the GAP without being brittle.
    let minGapX = Infinity;
    for (let i = 0; i < ALL_TILES.length; i++) {
      for (let j = i + 1; j < ALL_TILES.length; j++) {
        const a = ALL_TILES[i]!;
        const b = ALL_TILES[j]!;
        if (!overlapY(a, b)) continue; // not in the same row band
        if (overlapX(a, b)) continue; // vertically stacked, not column-adjacent
        const [left, right] = a.x < b.x ? [a, b] : [b, a];
        minGapX = Math.min(minGapX, right.x - (left.x + left.w));
      }
    }
    // Sanity: the bento grid does have column-adjacent neighbours.
    expect(Number.isFinite(minGapX)).toBe(true);
    expect(minGapX).toBe(GAP);
  });

  it('separates row-adjacent tiles (shared column band) by a minimal gap of 40px', () => {
    // Among pairs that share a column band (x-ranges overlap) and sit stacked
    // (no y-overlap), the smallest vertical gap is the uniform GAP. Pairs with a
    // tile between them (top vs. bottom) have a larger gap, so only the minimum
    // pins the GAP without being brittle.
    let minGapY = Infinity;
    for (let i = 0; i < ALL_TILES.length; i++) {
      for (let j = i + 1; j < ALL_TILES.length; j++) {
        const a = ALL_TILES[i]!;
        const b = ALL_TILES[j]!;
        if (!overlapX(a, b)) continue; // not in the same column band
        if (overlapY(a, b)) continue; // side by side, not row-adjacent
        const [top, bottom] = a.y < b.y ? [a, b] : [b, a];
        minGapY = Math.min(minGapY, bottom.y - (top.y + top.h));
      }
    }
    // Sanity: the bento grid does have row-adjacent neighbours.
    expect(Number.isFinite(minGapY)).toBe(true);
    expect(minGapY).toBe(GAP);
  });
});
